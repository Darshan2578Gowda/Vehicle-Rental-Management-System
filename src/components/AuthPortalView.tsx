import { useEffect, useState } from 'react';
import {
  Building2,
  CarFront,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  LifeBuoy,
  Lock,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type { AuthUser, PortalRole } from '../domain/types';
import {
  fetchAuthStatus,
  loginCustomer,
  loginOwner,
  registerCustomer,
  setupOwnerAccount,
  type AuthStatusResponse,
} from '../utils/authClient';
import { RoadsideSosModal } from './RoadsideSosModal';

interface AuthPortalViewProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
  totalVehicles: number;
  availableVehicles: number;
}

const PORTAL_HIGHLIGHTS = [
  {
    icon: CarFront,
    title: '200 Photo-Matched Indian Vehicles',
    detail: 'Basic cars, sedans, XUVs, EVs, bikes, cargo vans, pickups & supercars matched to studio photos.',
  },
  {
    icon: ClipboardCheck,
    title: 'Online & On-Spot Desk Booking',
    detail: 'Instant self-drive reservations online or walk-in counter registration with owner-entered KYC.',
  },
  {
    icon: Wallet,
    title: 'Refundable Security Deposit Ledger',
    detail: 'Track escrow holds, penalty deductions, breakdown credits, and UPI/NEFT refund references.',
  },
  {
    icon: ShieldCheck,
    title: 'MoRTH DL, Penalties & 24×7 SOS',
    detail: 'Driving licence registry, dual driver + owner penalty notices, GPS hubs, and Indian helplines.',
  },
];

export function AuthPortalView({
  onAuthenticated,
  totalVehicles,
  availableVehicles,
}: AuthPortalViewProps) {
  const [portal, setPortal] = useState<PortalRole>('user');
  const [userMode, setUserMode] = useState<'login' | 'register'>('register');
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showSos, setShowSos] = useState(false);

  // User portal state
  const [userIdentifier, setUserIdentifier] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Owner portal state
  const [ownerName, setOwnerName] = useState('Aditya Kulkarni');
  const [ownerPhone, setOwnerPhone] = useState('+91 80 4120 8890');
  const [ownerEmail, setOwnerEmail] = useState('owner@fleetledger.in');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerConfirm, setOwnerConfirm] = useState('');

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((data) => {
        if (!active) return;
        setStatus(data);
        if (data.defaultOwnerEmail) {
          setOwnerEmail(data.defaultOwnerEmail);
        }
        if (data.registeredCustomerCount > 0) {
          setUserMode('login');
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to reach the authentication server. Refresh to try again.');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function switchPortal(next: PortalRole) {
    setPortal(next);
    setError('');
    setShowPassword(false);
  }

  async function handleUserLogin(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await loginCustomer({
        identifier: userIdentifier.trim(),
        password: userPassword,
      });
      onAuthenticated(session.token, session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUserRegister(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (regPassword !== regConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await registerCustomer({
        name: regName.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim(),
        password: regPassword,
      });
      onAuthenticated(session.token, session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOwnerSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const isSetup = Boolean(status?.requiresOwnerSetup);
    if (isSetup && ownerPassword !== ownerConfirm) {
      setError('Owner passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const session = isSetup
        ? await setupOwnerAccount({
            name: ownerName.trim(),
            email: ownerEmail.trim(),
            phone: ownerPhone.trim(),
            password: ownerPassword,
          })
        : await loginOwner({
            email: ownerEmail.trim(),
            password: ownerPassword,
          });
      onAuthenticated(session.token, session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in to the owner portal.');
      if (isSetup) {
        fetchAuthStatus().then((fresh) => setStatus(fresh)).catch(() => undefined);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const requiresOwnerSetup = Boolean(status?.requiresOwnerSetup);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#090D0E] text-[#F1F5F6] relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(35,211,180,0.14),transparent_48%),radial-gradient(ellipse_at_bottom_right,rgba(16,112,96,0.12),transparent_50%)]"
      />

      {/* Minimal top strip matching the app shell */}
      <header className="relative z-10 h-15 border-b border-[#1A2429] bg-[#0B1012]/90 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#23D3B4] text-[#051815] flex items-center justify-center shrink-0">
              <CarFront className="w-4.5 h-4.5 stroke-[2.2]" aria-hidden="true" />
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[17px] font-bold tracking-tight text-[#F6FAFA]">
                FleetLedger
              </span>
              <span className="hidden sm:inline text-[11px] font-medium text-[#7D929C]">
                Karnataka Vehicle Rentals · INR (₹)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSos(true)}
            className="h-8.5 px-3 rounded-lg bg-[#3A210B] hover:bg-[#4F2D0F] border border-[#92400E]/80 text-[#FCD34D] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LifeBuoy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>SOS 24×7</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-[1080px] grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-8 lg:gap-10 items-center">
          {/* Left editorial overview */}
          <section className="space-y-6">
            <div className="space-y-3">
              <div className="text-[11.5px] font-mono uppercase tracking-[0.14em] text-[#23D3B4]">
                Unified Rental Workspace · Dual Portal Access
              </div>
              <h1 className="font-display text-[32px] sm:text-[42px] font-bold leading-[1.08] tracking-tight text-[#F6FAFA]">
                One dark console for customers and fleet owners.
              </h1>
              <p className="text-[14.5px] leading-relaxed text-[#95A7B0] max-w-xl">
                Customers can browse verified vehicles, book online or hold a counter slot, track refundable security deposits, and call 24×7 roadside help. Rental owners manage walk-in offline KYC registrations, telemetry, penalties, and escrow releases.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-md">
              <div className="rounded-xl border border-[#1E2B31] bg-[#11171A]/90 px-3.5 py-3">
                <div className="font-display text-[22px] font-bold text-[#F6FAFA] tabular-nums leading-none">
                  {totalVehicles}
                </div>
                <div className="mt-1.5 text-[11px] text-[#8396A0]">Fleet units</div>
              </div>
              <div className="rounded-xl border border-[#1E3B35] bg-[#0F1C1A]/90 px-3.5 py-3">
                <div className="font-display text-[22px] font-bold text-[#23D3B4] tabular-nums leading-none">
                  {availableVehicles}
                </div>
                <div className="mt-1.5 text-[11px] text-[#84ACA5]">Ready now</div>
              </div>
              <div className="rounded-xl border border-[#1E2B31] bg-[#11171A]/90 px-3.5 py-3">
                <div className="font-display text-[22px] font-bold text-[#F6FAFA] tabular-nums leading-none">
                  12
                </div>
                <div className="mt-1.5 text-[11px] text-[#8396A0]">Karnataka hubs</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PORTAL_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[#1C272D] bg-[#101619]/85 p-3.5 flex items-start gap-3"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[#142926] border border-[#1E443E] text-[#23D3B4] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#EFF5F6]">{item.title}</div>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-[#82959F]">{item.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right auth portal card */}
          <section className="rounded-2xl border border-[#202E35] bg-[#11171A]/95 shadow-2xl overflow-hidden">
            {/* Separate Portal Selector */}
            <div
              role="tablist"
              aria-label="Choose login portal"
              className="grid grid-cols-2 border-b border-[#1E2B31] bg-[#0C1114]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portal === 'user'}
                onClick={() => switchPortal('user')}
                className={`py-3.5 px-4 flex items-center justify-center gap-2 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  portal === 'user'
                    ? 'border-[#23D3B4] bg-[#11171A] text-[#23D3B4]'
                    : 'border-transparent text-[#8B9EA8] hover:text-[#EAF1F3]'
                }`}
              >
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                <span>User Portal</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portal === 'owner'}
                onClick={() => switchPortal('owner')}
                className={`py-3.5 px-4 flex items-center justify-center gap-2 text-[13px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  portal === 'owner'
                    ? 'border-[#23D3B4] bg-[#11171A] text-[#23D3B4]'
                    : 'border-transparent text-[#8B9EA8] hover:text-[#EAF1F3]'
                }`}
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                <span>Rental Owner Portal</span>
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {statusLoading ? (
                <div className="py-12 text-center text-[13px] text-[#8A9CA6]">
                  Checking portal configuration…
                </div>
              ) : portal === 'user' ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[20px] font-bold text-[#F5F9FA]">
                        {userMode === 'register' ? 'Create Customer Account' : 'Customer Sign In'}
                      </h2>
                      <p className="text-[12px] text-[#889BA5] mt-0.5">
                        Book self-drive vehicles online or reserve a counter slot for on-spot pickup.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B1012] border border-[#1E2A30]">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMode('login');
                        setError('');
                      }}
                      className={`h-8.5 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                        userMode === 'login'
                          ? 'bg-[#1A262B] text-[#F5F9FA] border border-[#2B3D45]'
                          : 'text-[#8497A1] hover:text-[#DCE6EA]'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMode('register');
                        setError('');
                      }}
                      className={`h-8.5 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                        userMode === 'register'
                          ? 'bg-[#1A262B] text-[#F5F9FA] border border-[#2B3D45]'
                          : 'text-[#8497A1] hover:text-[#DCE6EA]'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {userMode === 'login' ? (
                    <form onSubmit={handleUserLogin} className="space-y-3.5">
                      <div>
                        <label htmlFor="user-login-id" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                          Email Address or Indian Mobile (+91)
                        </label>
                        <input
                          id="user-login-id"
                          type="text"
                          value={userIdentifier}
                          onChange={(e) => setUserIdentifier(e.target.value)}
                          placeholder="e.g., priya.nair@example.in or 9845012345"
                          autoComplete="username"
                          required
                          className="w-full h-10 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                        />
                      </div>
                      <div>
                        <label htmlFor="user-login-pw" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="user-login-pw"
                            type={showPassword ? 'text' : 'password'}
                            value={userPassword}
                            onChange={(e) => setUserPassword(e.target.value)}
                            placeholder="Enter your password"
                            autoComplete="current-password"
                            required
                            className="w-full h-10 pl-3 pr-10 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7E929C] hover:text-[#E6EEF1] cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {error ? (
                        <div role="alert" className="p-2.5 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
                          {error}
                        </div>
                      ) : null}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-10.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>{submitting ? 'Signing in…' : 'Enter User Portal'}</span>
                      </button>

                      <p className="text-[11.5px] text-center text-[#7E919B]">
                        New renter?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setUserMode('register');
                            setError('');
                          }}
                          className="text-[#23D3B4] font-medium hover:underline cursor-pointer"
                        >
                          Create a customer account
                        </button>
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleUserRegister} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="user-reg-name" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Full Name
                          </label>
                          <input
                            id="user-reg-name"
                            type="text"
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            placeholder="e.g., Priya Nair"
                            autoComplete="name"
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                        <div>
                          <label htmlFor="user-reg-phone" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Indian Mobile (+91)
                          </label>
                          <input
                            id="user-reg-phone"
                            type="tel"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="+91 98450 12345"
                            autoComplete="tel"
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] font-mono text-[12.5px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="user-reg-email" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                          Email Address
                        </label>
                        <input
                          id="user-reg-email"
                          type="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="priya.nair@example.in"
                          autoComplete="email"
                          required
                          className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="user-reg-pw" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Password (8+ chars)
                          </label>
                          <input
                            id="user-reg-pw"
                            type={showPassword ? 'text' : 'password'}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Create password"
                            autoComplete="new-password"
                            minLength={8}
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                        <div>
                          <label htmlFor="user-reg-confirm" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Confirm Password
                          </label>
                          <input
                            id="user-reg-confirm"
                            type={showPassword ? 'text' : 'password'}
                            value={regConfirm}
                            onChange={(e) => setRegConfirm(e.target.value)}
                            placeholder="Repeat password"
                            autoComplete="new-password"
                            minLength={8}
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-[11.5px] text-[#8DA0AA] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showPassword}
                          onChange={(e) => setShowPassword(e.target.checked)}
                          className="accent-[#23D3B4]"
                        />
                        <span>Show passwords</span>
                      </label>

                      {error ? (
                        <div role="alert" className="p-2.5 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
                          {error}
                        </div>
                      ) : null}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-10.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" aria-hidden="true" />
                        <span>{submitting ? 'Creating account…' : 'Register & Enter User Portal'}</span>
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <>
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#23D3B4]">
                      {requiresOwnerSetup ? 'First-Run Owner Setup' : 'Authorized Operator Access'}
                    </div>
                    <h2 className="font-display text-[20px] font-bold text-[#F5F9FA] mt-0.5">
                      {requiresOwnerSetup ? 'Claim Rental Owner Account' : 'Rental Owner Sign In'}
                    </h2>
                    <p className="text-[12px] text-[#889BA5] mt-0.5">
                      {requiresOwnerSetup
                        ? 'Set your private owner password to unlock fleet management, walk-in offline KYC registration, analytics, and deposit releases.'
                        : status?.ownerEnvConfigured
                          ? 'Protected by server-side OWNER_PASSCODE. Sign in with your operator credentials.'
                          : 'Manage fleet inventory, offline on-spot registrations, GPS dispatches, penalties, and refundable deposits.'}
                    </p>
                  </div>

                  <form onSubmit={handleOwnerSubmit} className="space-y-3">
                    {requiresOwnerSetup ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="owner-name" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Owner / Manager Name
                          </label>
                          <input
                            id="owner-name"
                            type="text"
                            value={ownerName}
                            onChange={(e) => setOwnerName(e.target.value)}
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                        <div>
                          <label htmlFor="owner-phone" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                            Control Desk Phone
                          </label>
                          <input
                            id="owner-phone"
                            type="tel"
                            value={ownerPhone}
                            onChange={(e) => setOwnerPhone(e.target.value)}
                            required
                            className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] font-mono text-[12.5px] text-[#F4F8F9] focus:outline-none focus:border-[#23D3B4]"
                          />
                        </div>
                      </div>
                    ) : null}

                    <div>
                      <label htmlFor="owner-email" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                        Owner Email Address
                      </label>
                      <input
                        id="owner-email"
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        autoComplete="username"
                        required
                        className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] focus:outline-none focus:border-[#23D3B4]"
                      />
                    </div>

                    <div>
                      <label htmlFor="owner-password" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                        {requiresOwnerSetup ? 'Create Owner Password (8+ chars)' : 'Owner Password'}
                      </label>
                      <div className="relative">
                        <input
                          id="owner-password"
                          type={showPassword ? 'text' : 'password'}
                          value={ownerPassword}
                          onChange={(e) => setOwnerPassword(e.target.value)}
                          placeholder={requiresOwnerSetup ? 'Choose a strong password' : 'Enter owner password'}
                          autoComplete={requiresOwnerSetup ? 'new-password' : 'current-password'}
                          minLength={requiresOwnerSetup ? 8 : 1}
                          required
                          className="w-full h-9.5 pl-3 pr-10 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7E929C] hover:text-[#E6EEF1] cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {requiresOwnerSetup ? (
                      <div>
                        <label htmlFor="owner-confirm" className="block text-[12px] font-medium text-[#C5D2D9] mb-1">
                          Confirm Owner Password
                        </label>
                        <input
                          id="owner-confirm"
                          type={showPassword ? 'text' : 'password'}
                          value={ownerConfirm}
                          onChange={(e) => setOwnerConfirm(e.target.value)}
                          placeholder="Repeat owner password"
                          autoComplete="new-password"
                          minLength={8}
                          required
                          className="w-full h-9.5 px-3 rounded-lg bg-[#0B1012] border border-[#26343B] text-[13px] text-[#F4F8F9] placeholder:text-[#5F727C] focus:outline-none focus:border-[#23D3B4]"
                        />
                      </div>
                    ) : null}

                    {error ? (
                      <div role="alert" className="p-2.5 rounded-lg bg-[#3A151E] border border-[#742034] text-[12px] text-[#FDA4AF]">
                        {error}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-10.5 rounded-xl bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {submitting
                          ? 'Authenticating…'
                          : requiresOwnerSetup
                            ? 'Set Password & Open Owner Portal'
                            : 'Sign In to Owner Portal'}
                      </span>
                    </button>

                    <p className="text-[11px] text-[#738791] leading-snug">
                      Sessions stay in active memory and credentials are hashed server-side. Configure <span className="font-mono text-[#A6BCC6]">OWNER_PASSCODE</span> in Settings → Secrets for persistent owner login across restarts.
                    </p>
                  </form>
                </>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#182227] py-3 px-4 sm:px-6 text-[11.5px] text-[#72858F]">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Emergency India Helplines: 112 (Police/SOS) · 1033 (NHAI Highway Patrol) · 108 (Ambulance) · 1073 (Road Accident)</span>
          <span className="font-mono text-[#8FA4AE]">Control Desk: +91 80 4120 8890</span>
        </div>
      </footer>

      {showSos ? (
        <RoadsideSosModal
          role="user"
          activeAgreements={[]}
          onClose={() => setShowSos(false)}
        />
      ) : null}
    </div>
  );
}
