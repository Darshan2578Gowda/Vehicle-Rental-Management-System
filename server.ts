import 'dotenv/config';
import express from 'express';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

interface CompactFleetItem {
  id: string;
  name: string;
  category: string;
  dailyRate: number;
  status: string;
  location: string;
  specs: string;
  dailyKmLimit: number | null;
  extraKmRate: number;
  conditionGrade: string;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantFilters {
  budgetPerDay?: number;
  city?: string;
  category?: string;
  days?: number;
  seats?: number;
}

type PortalRole = 'user' | 'owner';

interface PublicAuthUser {
  id: string;
  role: PortalRole;
  name: string;
  email: string;
  phone: string;
}

interface StoredAccount extends PublicAuthUser {
  salt: string;
  passwordHash: string;
}

interface SessionEntry {
  user: PublicAuthUser;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_SESSIONS = 500;
const AUTH_RATE_MAX_REQUESTS = 25;
const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const registeredUsers = new Map<string, StoredAccount>();
const userPhoneIndex = new Map<string, string>();
const activeSessions = new Map<string, SessionEntry>();
let claimedOwner: StoredAccount | null = null;
let ownerSetupLock = false;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, number[]>();
const authRateBuckets = new Map<string, number[]>();

function checkBucketLimit(
  bucket: Map<string, number[]>,
  clientKey: string,
  maxRequests: number,
): boolean {
  const now = Date.now();
  if (bucket.size > 500) {
    for (const [key, timestamps] of bucket.entries()) {
      const fresh = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) bucket.delete(key);
      else bucket.set(key, fresh);
    }
  }
  const existing = (bucket.get(clientKey) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (existing.length >= maxRequests) {
    bucket.set(clientKey, existing);
    return false;
  }
  existing.push(now);
  bucket.set(clientKey, existing);
  return true;
}

function normalizeServerIndianPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '');
  let local = '';
  if (digits.length === 10) local = digits;
  else if (digits.length === 12 && digits.startsWith('91')) local = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) local = digits.slice(1);
  else return null;
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
}

function hashPassword(password: string): { salt: string; passwordHash: string } {
  const salt = randomBytes(16).toString('hex');
  const passwordHash = scryptSync(password, salt, 64).toString('hex');
  return { salt, passwordHash };
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyEnvSecret(candidate: string, envSecret: string): boolean {
  const a = createHash('sha256').update(candidate, 'utf8').digest();
  const b = createHash('sha256').update(envSecret, 'utf8').digest();
  return timingSafeEqual(a, b);
}

function getEnvOwnerPasscode(): string {
  return (process.env.OWNER_PASSCODE ?? '').trim();
}

function getEnvOwnerEmail(): string {
  const raw = (process.env.OWNER_EMAIL ?? '').trim().toLowerCase();
  return raw && SIMPLE_EMAIL_RE.test(raw) ? raw : 'owner@fleetledger.in';
}

function createSession(user: PublicAuthUser): string {
  const now = Date.now();
  if (activeSessions.size >= MAX_SESSIONS) {
    for (const [tok, entry] of activeSessions.entries()) {
      if (entry.expiresAt <= now) activeSessions.delete(tok);
    }
    if (activeSessions.size >= MAX_SESSIONS) {
      const oldestKey = activeSessions.keys().next().value;
      if (oldestKey) activeSessions.delete(oldestKey);
    }
  }
  const token = randomBytes(32).toString('base64url');
  activeSessions.set(token, { user: { ...user }, expiresAt: now + SESSION_TTL_MS });
  return token;
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 20 && token.length <= 200 ? token : null;
}

function getAuthenticatedSession(req: express.Request): { token: string; user: PublicAuthUser } | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const entry = activeSessions.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  return { token, user: entry.user };
}

function toPublicUser(acc: StoredAccount): PublicAuthUser {
  return {
    id: acc.id,
    role: acc.role,
    name: acc.name,
    email: acc.email,
    phone: acc.phone,
  };
}

function checkRateLimit(clientKey: string): boolean {
  return checkBucketLimit(rateBuckets, clientKey, RATE_MAX_REQUESTS);
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function clampPositiveNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (value < min || value > max) return undefined;
  return Math.round(value);
}

function sanitizeFleet(raw: unknown): CompactFleetItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CompactFleetItem[] = [];
  for (const entry of raw.slice(0, 120)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = clampString(obj.id, 60);
    const name = clampString(obj.name, 100);
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id) || !name) continue;
    const dailyRate = clampPositiveNumber(obj.dailyRate, 1, 500_000) ?? 0;
    const extraKmRate = clampPositiveNumber(obj.extraKmRate, 0, 500) ?? 0;
    const dailyKmLimit =
      obj.dailyKmLimit === null
        ? null
        : (clampPositiveNumber(obj.dailyKmLimit, 50, 5000) ?? 250);
    items.push({
      id,
      name,
      category: clampString(obj.category, 32),
      dailyRate,
      status: clampString(obj.status, 24),
      location: clampString(obj.location, 80),
      specs: clampString(obj.specs, 120),
      dailyKmLimit,
      extraKmRate,
      conditionGrade: clampString(obj.conditionGrade, 24) || 'Good',
    });
  }
  return items;
}

function sanitizeHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatTurn[] = [];
  for (const entry of raw.slice(-8)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const role = obj.role === 'assistant' ? 'assistant' : obj.role === 'user' ? 'user' : null;
    const text = clampString(obj.text, 700);
    if (role && text) {
      turns.push({ role, text });
    }
  }
  return turns;
}

function sanitizeFilters(raw: unknown): AssistantFilters {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  return {
    budgetPerDay: clampPositiveNumber(obj.budgetPerDay, 300, 500_000),
    city: clampString(obj.city, 60) || undefined,
    category: clampString(obj.category, 24) || undefined,
    days: clampPositiveNumber(obj.days, 1, 90),
    seats: clampPositiveNumber(obj.seats, 1, 10),
  };
}

const SYSTEM_INSTRUCTION = `You are the FleetLedger Rental Concierge for an Indian self-drive vehicle rental network across Karnataka (Bengaluru hubs, Mysuru, Mangaluru, Hubballi, Belagavi, Shivamogga, Udupi, Davanagere, Ballari, Kalaburagi, Madikeri, and Tumakuru).

Help customers choose suitable vehicles from the provided live fleet snapshot, answer availability and pricing questions in Indian Rupees (₹, Indian numbering), and clearly explain FleetLedger's Indian rental policies:
- Driving License & Age: Valid MoRTH / Sarathi Parivahan Indian DL required (e.g., KA01 2019 0044218). Minimum age 18 for basic cars, sedans, EVs, and two-wheelers (MCWG for geared bikes, LMV for cars); minimum age 21 for Sports Cars and Pickup Trucks.
- Multi-Day Pricing Adjustments:
  * Basic Car: 5% off 4-6 days, 12% off 7+ days; insurance ₹400/day; default 220-250 km/day limit.
  * Car / Sedan: 10% off 7+ days; insurance ₹650/day; default 250-300 km/day limit.
  * XUV / SUV: +8% short-trip utility fee on 1-2 days, 8% off 7+ days; insurance ₹950/day; default 280-300 km/day limit.
  * Sports Car: +10% performance prep on 1-2 days, 6% off 5+ days; insurance ₹3,800/day; default 150-180 km/day limit.
  * Bike / Scooter: 5% touring discount on 5+ days; insurance ₹250-350/day; helmet included; default 180-220 km/day limit.
  * Pickup Truck: +₹1,200 bed-liner prep fee, 7% off 7+ days; insurance ₹1,100/day; default 250-280 km/day limit.
  * Electric: 12% off 5+ days; charging access included; unlimited default mileage.
- Late-Return Penalties: Basic 1.35x/day (+₹500 at 2+ days), Sedan 1.5x/day, SUV 1.65x/day (+₹1,500), Pickup 1.85x/day (+₹2,000), Sports 2.25x/day (+₹5,000), Bike 1.25x/day (+₹600 at 3+ days), Electric 1.4x/day (+₹1,200 at 2+ days). Overdue unreturned bookings may also incur automated rent escalation reminders.
- Smart Cancellation Slabs: 48+ hours before pickup = 0% fee (100% refund); 24-48 hours = 10% fee (90% refund); under 24 hours / pickup day = 25% fee (75% refund); mid-trip cancellation = elapsed days billed plus 20% early-termination fee on the remaining balance.
- Loyalty Points: Earn 1 point per ₹100 spent on completed returns. Redeem 1 point = ₹1 discount (up to 15% of base rental). Tiers: Silver (0-999 pts), Gold (1,000-2,499 pts), Platinum (2,500+ pts).
- QR Code Pickup: Every vehicle has a unique QR pickup code displaying plate, condition grade, odometer, daily km limit, and tariff for fast verification at handover.
- Waiting List: If a desired model is rented or in maintenance, customers can join its waiting list to receive an alert once returned.

STRICT RULES:
1. Only cite vehicles and exact prices present in the JSON fleet list supplied with the user message.
2. Never invent vehicle IDs. Return up to 4 most relevant vehicle IDs in recommendedVehicleIds (prefer "available" units unless the customer explicitly asks about unavailable ones).
3. Keep the reply crisp, practical, formatted in plain readable paragraphs without cluttered markdown headings. Mention estimated totals when days are given.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'Helpful concise answer grounded in the live Indian rental fleet and policies.',
    },
    recommendedVehicleIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Up to 4 exact vehicle ids from the supplied fleet list that best match the request.',
    },
    policyHighlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Up to 3 short policy facts relevant to the user question (under 100 chars each).',
    },
  },
  required: ['reply', 'recommendedVehicleIds', 'policyHighlights'],
};

function selectRelevantFleetSlice(
  fleet: CompactFleetItem[],
  filters: AssistantFilters,
  message: string,
): CompactFleetItem[] {
  const lower = message.toLowerCase();
  const scored = fleet.map((item) => {
    let score = item.status === 'available' ? 20 : 0;
    if (filters.category && filters.category !== 'all' && item.category === filters.category) {
      score += 30;
    }
    if (filters.city && filters.city !== 'all') {
      const cityToken = filters.city.split(',')[0].replace(/hub/i, '').trim().toLowerCase();
      if (cityToken && item.location.toLowerCase().includes(cityToken)) score += 25;
    }
    if (filters.budgetPerDay) {
      if (item.dailyRate <= filters.budgetPerDay) score += 28;
      else if (item.dailyRate <= filters.budgetPerDay * 1.25) score += 10;
    }
    const nameTokens = item.name.toLowerCase().split(/\s+/);
    for (const token of nameTokens) {
      if (token.length >= 3 && lower.includes(token)) score += 45;
    }
    if (lower.includes(item.category.toLowerCase())) score += 18;
    if (lower.includes('scooter') && /activa|jupiter|access|ather|ola|chetak|iqube/i.test(item.name)) {
      score += 40;
    }
    if ((lower.includes('7 seat') || lower.includes('family') || lower.includes('mpv')) && /7 seats|8 seats/i.test(item.specs)) {
      score += 35;
    }
    if ((lower.includes('cheap') || lower.includes('budget') || lower.includes('economical')) && item.dailyRate <= 1800) {
      score += 22;
    }
    if ((lower.includes('luxury') || lower.includes('sport') || lower.includes('wedding')) && (item.category === 'sports' || item.dailyRate >= 7000)) {
      score += 26;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.dailyRate - b.item.dailyRate);
  return scored.slice(0, 48).map((s) => s.item);
}

function classifyGeminiError(err: unknown): { status: number; message: string } {
  const statusRaw = (err as { status?: unknown; statusCode?: unknown })?.status ??
    (err as { statusCode?: unknown })?.statusCode;
  const numericStatus = typeof statusRaw === 'number' ? statusRaw : 502;
  const text = err instanceof Error ? err.message : String(err);

  if (numericStatus === 400 || numericStatus === 401 || numericStatus === 403 || /API_KEY|permission denied|unauthorized/i.test(text)) {
    return {
      status: 403,
      message: 'The Gemini API key was rejected or lacks permission. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (numericStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(text)) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota has been reached. Check your key allocation in Settings > Secrets or retry shortly.',
    };
  }
  if (numericStatus === 404) {
    return {
      status: 502,
      message: 'The configured AI concierge model is temporarily unavailable. Please try again in a moment.',
    };
  }
  if (numericStatus === 503 || /UNAVAILABLE|high demand|overloaded/i.test(text)) {
    return {
      status: 503,
      message: 'The AI concierge model is temporarily experiencing high demand. Please retry in a few seconds.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach the AI concierge right now. Please try again shortly.',
  };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.use('/api/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/auth/status', (_req, res) => {
    const ownerEnvConfigured = getEnvOwnerPasscode().length > 0;
    const ownerClaimed = claimedOwner !== null;
    res.json({
      requiresOwnerSetup: !ownerEnvConfigured && !ownerClaimed,
      ownerEnvConfigured,
      registeredCustomerCount: registeredUsers.size,
      defaultOwnerEmail: claimedOwner?.email ?? getEnvOwnerEmail(),
    });
  });

  app.post('/api/auth/owner/setup', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkBucketLimit(authRateBuckets, `auth:${clientIp}`, AUTH_RATE_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
      return;
    }
    if (getEnvOwnerPasscode().length > 0 || claimedOwner !== null || ownerSetupLock) {
      res.status(409).json({ error: 'Rental owner account is already configured. Please sign in.' });
      return;
    }
    ownerSetupLock = true;
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const name = clampString(body.name, 80) || 'Aditya Kulkarni';
      const email = clampString(body.email, 120).toLowerCase() || getEnvOwnerEmail();
      const rawPhone = clampString(body.phone, 24) || '+91 80 4120 8890';
      const password = typeof body.password === 'string' ? body.password : '';

      if (name.length < 2) {
        res.status(400).json({ error: 'Owner display name must be at least 2 characters.' });
        return;
      }
      if (!SIMPLE_EMAIL_RE.test(email)) {
        res.status(400).json({ error: 'Enter a valid owner email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Owner password must be between 8 and 128 characters.' });
        return;
      }

      const { salt, passwordHash } = hashPassword(password);
      claimedOwner = {
        id: 'owner-primary',
        role: 'owner',
        name,
        email,
        phone: rawPhone,
        salt,
        passwordHash,
      };
      const user = toPublicUser(claimedOwner);
      const token = createSession(user);
      res.status(201).json({ token, user });
    } finally {
      ownerSetupLock = false;
    }
  });

  app.post('/api/auth/owner/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkBucketLimit(authRateBuckets, `auth:${clientIp}`, AUTH_RATE_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const emailInput = clampString(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const envPasscode = getEnvOwnerPasscode();

    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Enter your rental owner password.' });
      return;
    }

    if (envPasscode.length > 0) {
      const expectedEmail = getEnvOwnerEmail();
      const emailOk = !emailInput || emailInput === expectedEmail;
      if (!emailOk || !verifyEnvSecret(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid rental owner credentials.' });
        return;
      }
      const user: PublicAuthUser = {
        id: 'owner-primary',
        role: 'owner',
        name: 'Aditya Kulkarni',
        email: expectedEmail,
        phone: '+91 80 4120 8890',
      };
      const token = createSession(user);
      res.json({ token, user });
      return;
    }

    if (!claimedOwner) {
      res.status(409).json({ error: 'No owner account exists yet. Complete first-run setup first.' });
      return;
    }
    if (emailInput && emailInput !== claimedOwner.email) {
      res.status(401).json({ error: 'Invalid rental owner credentials.' });
      return;
    }
    if (!verifyPassword(password, claimedOwner.salt, claimedOwner.passwordHash)) {
      res.status(401).json({ error: 'Invalid rental owner credentials.' });
      return;
    }
    const user = toPublicUser(claimedOwner);
    const token = createSession(user);
    res.json({ token, user });
  });

  app.post('/api/auth/user/register', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkBucketLimit(authRateBuckets, `auth:${clientIp}`, AUTH_RATE_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a minute.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const name = clampString(body.name, 80);
    const email = clampString(body.email, 120).toLowerCase();
    const phone = normalizeServerIndianPhone(body.phone);
    const password = typeof body.password === 'string' ? body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!SIMPLE_EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!phone) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (+91).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (registeredUsers.has(email) || userPhoneIndex.has(phone)) {
      res.status(409).json({ error: 'An account with this email or mobile number already exists. Please sign in.' });
      return;
    }

    const { salt, passwordHash } = hashPassword(password);
    const account: StoredAccount = {
      id: `usr-${randomBytes(6).toString('hex')}`,
      role: 'user',
      name,
      email,
      phone,
      salt,
      passwordHash,
    };
    registeredUsers.set(email, account);
    userPhoneIndex.set(phone, email);
    const user = toPublicUser(account);
    const token = createSession(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/user/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkBucketLimit(authRateBuckets, `auth:${clientIp}`, AUTH_RATE_MAX_REQUESTS)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const identifier = clampString(body.identifier ?? body.email, 120);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password || password.length > 128) {
      res.status(400).json({ error: 'Enter your registered email or mobile number and password.' });
      return;
    }

    let account: StoredAccount | undefined;
    const normalizedPhone = normalizeServerIndianPhone(identifier);
    if (normalizedPhone) {
      const mappedEmail = userPhoneIndex.get(normalizedPhone);
      if (mappedEmail) account = registeredUsers.get(mappedEmail);
    } else {
      account = registeredUsers.get(identifier.toLowerCase());
    }

    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid customer credentials. Check your email/mobile and password.' });
      return;
    }

    const user = toPublicUser(account);
    const token = createSession(user);
    res.json({ token, user });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ user: session.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) activeSessions.delete(token);
    res.json({ ok: true });
  });

  app.post('/api/assistant', async (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to the User or Rental Owner portal to use the AI assistant.' });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many concierge requests in one minute. Please pause briefly and try again.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini AI concierge is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable AI recommendations.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const message = clampString(body.message, 1200);
    if (!message) {
      res.status(400).json({ error: 'Please enter a question or vehicle requirement.' });
      return;
    }

    const filters = sanitizeFilters(body.filters);
    const history = sanitizeHistory(body.history);
    const fleet = sanitizeFleet(body.fleet);
    const validIds = new Set(fleet.map((f) => f.id));
    const availableCount = fleet.filter((f) => f.status === 'available').length;
    const rentedCount = fleet.filter((f) => f.status === 'rented').length;
    const fleetSlice = selectRelevantFleetSlice(fleet, filters, message);

    const filterSummary = Object.entries(filters)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');

    const historyText =
      history.length > 0
        ? `Recent conversation:\n${history.map((t) => `${t.role === 'user' ? 'Customer' : 'Concierge'}: ${t.text}`).join('\n')}\n\n`
        : '';

    const prompt = [
      `Fleet totals: ${fleet.length} total vehicles (${availableCount} available, ${rentedCount} currently rented).`,
      filterSummary ? `Selected customer preferences: ${filterSummary}.` : '',
      `Top relevant vehicles JSON (${fleetSlice.length} shown):\n${JSON.stringify(fleetSlice)}`,
      '',
      `${historyText}Customer message: ${message}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'The AI concierge returned an empty reply. Please try rephrasing your question.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        reply?: unknown;
        recommendedVehicleIds?: unknown;
        policyHighlights?: unknown;
      };

      const reply = clampString(parsed.reply, 2400);
      if (!reply) {
        res.status(502).json({ error: 'The AI concierge returned an unexpected payload. Please try again.' });
        return;
      }

      const recommendedVehicleIds = Array.isArray(parsed.recommendedVehicleIds)
        ? Array.from(
            new Set(
              parsed.recommendedVehicleIds
                .filter((id): id is string => typeof id === 'string' && validIds.has(id)),
            ),
          ).slice(0, 4)
        : [];

      const policyHighlights = Array.isArray(parsed.policyHighlights)
        ? parsed.policyHighlights
            .map((entry) => clampString(entry, 120))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      res.json({
        reply,
        recommendedVehicleIds,
        policyHighlights,
      });
    } catch (err) {
      console.error('Assistant request error:', err instanceof Error ? err.message : 'Unknown error');
      const mapped = classifyGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR and WebSockets are disabled in middleware mode; stub /@vite/client so Vite 8
    // never attempts a dead ws:// connection while keeping CSS updateStyle/removeStyle working.
    const viteClientStub = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`;
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(viteClientStub);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FleetLedger server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
