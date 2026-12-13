import type { AuthUser } from '../domain/types';

export interface AuthStatusResponse {
  requiresOwnerSetup: boolean;
  ownerEnvConfigured: boolean;
  registeredCustomerCount: number;
  defaultOwnerEmail: string;
}

export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return data;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/status', { cache: 'no-store' });
  return parseJson<AuthStatusResponse>(res);
}

export async function setupOwnerAccount(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/owner/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  return parseJson<AuthSessionResponse>(res);
}

export async function loginOwner(input: {
  email: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/owner/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  return parseJson<AuthSessionResponse>(res);
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/user/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  return parseJson<AuthSessionResponse>(res);
}

export async function loginCustomer(input: {
  identifier: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(input),
  });
  return parseJson<AuthSessionResponse>(res);
}

export async function logoutSession(token: string | null): Promise<void> {
  if (!token) return;
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => undefined);
}
