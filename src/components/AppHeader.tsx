import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  Calculator,
  CarFront,
  ChevronDown,
  ClipboardList,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import type { AppView, AuthUser } from '../domain/types';

interface AppHeaderProps {
  activeView: AppView;
  currentUser: AuthUser;
  onSelectView: (view: AppView) => void;
  onAddVehicle: () => void;
  onResetSampleData: () => void;
  onOpenSos: () => void;
  onSignOut: () => void;
  overdueCount: number;
  operationsBadgeCount: number;
  pendingDepositsCount: number;
}

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const OWNER_NAV: NavItem[] = [
  { id: 'fleet', label: 'Fleet', icon: CarFront },
  { id: 'rentals', label: 'Bookings', icon: ClipboardList },
  { id: 'deposits', label: 'Deposits', icon: Wallet },
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'tracking', label: 'GPS', icon: MapPin },
  { id: 'operations', label: 'Ops', icon: ShieldCheck },
  { id: 'assistant', label: 'AI', icon: Bot },
];

const USER_NAV: NavItem[] = [
  { id: 'fleet', label: 'Fleet', icon: CarFront },
  { id: 'rentals', label: 'My Bookings', icon: ClipboardList },
  { id: 'deposits', label: 'Deposits', icon: Wallet },
  { id: 'operations', label: 'Licences & Perks', icon: ShieldCheck },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
];

const TOOL_NAV: {
  id: AppView;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  {
    id: 'calculator',
    label: 'Rate Calculator',
    description: 'Compare polymorphic daily fares & late fees',
    icon: Calculator,
  },
  {
    id: 'model',
    label: 'OOP Model',
    description: 'Inheritance hierarchy & pricing overrides',
    icon: Layers,
  },
];

export function AppHeader({
  activeView,
  currentUser,
  onSelectView,
  onAddVehicle,
  onResetSampleData,
  onOpenSos,
  onSignOut,
  overdueCount,
  operationsBadgeCount,
  pendingDepositsCount,
}: AppHeaderProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toolsRef = useRef<HTMLDivElement | null>(null);
  const resetRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  const isOwner = currentUser.role === 'owner';
  const navItems = isOwner ? OWNER_NAV : USER_NAV;
  const isToolActive = activeView === 'calculator' || activeView === 'model';

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (toolsRef.current && !toolsRef.current.contains(target)) setToolsOpen(false);
      if (resetRef.current && !resetRef.current.contains(target)) setResetOpen(false);
      if (accountRef.current && !accountRef.current.contains(target)) setAccountOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setToolsOpen(false);
        setResetOpen(false);
        setAccountOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  function selectAndClose(view: AppView) {
    onSelectView(view);
    setToolsOpen(false);
    setAccountOpen(false);
    setMobileOpen(false);
  }

  function getBadge(id: AppView): { count: number; tone: 'danger' | 'amber' } {
    if (!isOwner) return { count: 0, tone: 'danger' };
    if (id === 'rentals' && overdueCount > 0) return { count: overdueCount, tone: 'danger' };
    if (id === 'deposits' && pendingDepositsCount > 0) {
      return { count: pendingDepositsCount, tone: 'amber' };
    }
    if (id === 'operations' && operationsBadgeCount > 0) {
      return { count: operationsBadgeCount, tone: 'danger' };
    }
    return { count: 0, tone: 'danger' };
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#1B2B2D] bg-[#0A1113]/92 backdrop-blur-md print:hidden">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-15 flex items-center justify-between gap-2">
        {/* Brand */}
        <button
          type="button"
          onClick={() => selectAndClose('fleet')}
          className="inline-flex items-center gap-2 text-left whitespace-nowrap shrink-0 group cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-[#102E29] border border-[#23D3B4]/45 flex items-center justify-center text-[#23D3B4] group-hover:border-[#23D3B4] transition-colors">
            <CarFront className="w-4.5 h-4.5" aria-hidden="true" />
          </span>
          <span className="font-display text-[17px] font-bold tracking-[-0.025em] text-[#F4F8F9]">
            FleetLedger
          </span>
        </button>

        {/* Desktop horizontal primary nav */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center h-full gap-0.5 min-w-0"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectAndClose(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1.5 text-[12px] xl:text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#23D3B4]' : 'text-[#9BAEB5] hover:text-[#F1F5F6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>{item.label}</span>
                {badge.count > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold leading-none tabular-nums ${
                      badge.tone === 'amber'
                        ? 'bg-[#D97706] text-white'
                        : 'bg-[#E11D48] text-white'
                    }`}
                  >
                    {badge.count}
                  </span>
                ) : null}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1.5 bottom-0 h-[2px] bg-[#23D3B4] rounded-t"
                  />
                ) : null}
              </button>
            );
          })}

          {isOwner ? (
            <div className="relative h-full flex items-center" ref={toolsRef}>
              <button
                type="button"
                onClick={() => setToolsOpen((prev) => !prev)}
                aria-expanded={toolsOpen}
                aria-haspopup="menu"
                className={`relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1 text-[12px] xl:text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isToolActive || toolsOpen
                    ? 'text-[#23D3B4]'
                    : 'text-[#9BAEB5] hover:text-[#F1F5F6]'
                }`}
              >
                <span>Tools</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
                {isToolActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1.5 bottom-0 h-[2px] bg-[#23D3B4] rounded-t"
                  />
                ) : null}
              </button>

              {toolsOpen ? (
                <div
                  role="menu"
                  aria-label="Fleet tools"
                  className="absolute right-0 top-[calc(100%+4px)] w-64 rounded-xl border border-[#223438] bg-[#10181B] shadow-2xl p-1.5 space-y-0.5 z-50"
                >
                  {TOOL_NAV.map((tool) => {
                    const Icon = tool.icon;
                    const active = activeView === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        role="menuitem"
                        onClick={() => selectAndClose(tool.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg flex items-start gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#12322D] text-[#23D3B4]'
                            : 'text-[#DCE6E9] hover:bg-[#172327]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
                        <span className="min-w-0">
                          <span className="block text-[12.5px] font-semibold leading-tight">
                            {tool.label}
                          </span>
                          <span className="block text-[11px] text-[#83969E] mt-0.5 leading-snug">
                            {tool.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSos}
            className="h-8.5 px-2.5 rounded-lg bg-[#3A210B] hover:bg-[#4F2D0F] border border-[#92400E]/80 text-[#FCD34D] text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <LifeBuoy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>SOS 24×7</span>
          </button>

          {isOwner ? (
            <>
              <div className="relative hidden sm:block" ref={resetRef}>
                <button
                  type="button"
                  onClick={() => setResetOpen((prev) => !prev)}
                  aria-label="Reset sample fleet data"
                  aria-expanded={resetOpen}
                  title="Reset sample fleet data"
                  className="w-8.5 h-8.5 rounded-lg border border-[#213136] bg-[#10181B] hover:border-[#2F464C] text-[#95A9B0] hover:text-[#F1F5F6] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {resetOpen ? (
                  <div
                    role="dialog"
                    aria-label="Confirm reset sample data"
                    className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-xl border border-[#2B3D42] bg-[#10181B] shadow-2xl p-3.5 space-y-2.5 z-50"
                  >
                    <p className="text-[12px] text-[#D7E3E7] leading-snug">
                      Restore the default 200-vehicle photo-matched Karnataka fleet, licences, penalties, and demo trips?
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setResetOpen(false)}
                        className="px-2.5 py-1 rounded-lg text-[11.5px] text-[#9AAEB5] hover:text-white bg-[#182327] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetOpen(false);
                          onResetSampleData();
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11.5px] font-semibold bg-[#E11D48] hover:bg-[#BE123C] text-white cursor-pointer"
                      >
                        Reset Fleet
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={onAddVehicle}
                className="h-8.5 px-2.5 xl:px-3 rounded-lg bg-[#23D3B4] hover:bg-[#3CE0C3] text-[#051815] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Add</span>
              </button>
            </>
          ) : null}

          {/* Portal account menu */}
          <div className="relative" ref={accountRef}>
            <button
              type="button"
              onClick={() => setAccountOpen((prev) => !prev)}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              className="h-8.5 px-2.5 rounded-lg border border-[#22343B] bg-[#11191D] hover:border-[#23D3B4]/60 text-[#E5EEF1] text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {isOwner ? (
                <Building2 className="w-3.5 h-3.5 text-[#23D3B4] shrink-0" aria-hidden="true" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-[#23D3B4] shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline max-w-[92px] truncate">
                {isOwner ? 'Owner' : currentUser.name.split(' ')[0]}
              </span>
              <ChevronDown className="w-3 h-3 text-[#8AA0AA]" aria-hidden="true" />
            </button>
            {accountOpen ? (
              <div
                role="menu"
                aria-label="Account menu"
                className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-xl border border-[#23353C] bg-[#10181B] shadow-2xl p-3 space-y-2.5 z-50"
              >
                <div className="pb-2 border-b border-[#1D2B31]">
                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#23D3B4]">
                    {isOwner ? 'Rental Owner Portal' : 'Customer User Portal'}
                  </div>
                  <div className="text-[13px] font-semibold text-[#F5F9FA] truncate mt-0.5">
                    {currentUser.name}
                  </div>
                  <div className="text-[11px] text-[#859AA4] truncate">{currentUser.email}</div>
                  <div className="text-[11px] font-mono text-[#9CB0B9]">{currentUser.phone}</div>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    onSignOut();
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#1A252A] hover:bg-[#311720] border border-[#283840] hover:border-[#6F2237] text-[12px] font-semibold text-[#E5EEF1] hover:text-[#FDA4AF] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Switch Portal / Sign Out</span>
                </button>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden w-8.5 h-8.5 rounded-lg border border-[#213136] bg-[#10181B] text-[#DCE6E9] hover:border-[#23D3B4] inline-flex items-center justify-center cursor-pointer"
          >
            {mobileOpen ? (
              <X className="w-4.5 h-4.5" aria-hidden="true" />
            ) : (
              <Menu className="w-4.5 h-4.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile slide-down menu */}
      {mobileOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#1C2A2E] bg-[#0B1315] px-4 py-3 space-y-1"
        >
          {[...navItems, ...(isOwner ? TOOL_NAV : [])].map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            const badge = getBadge(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectAndClose(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#11312C] text-[#23D3B4] border border-[#1E564C]'
                    : 'text-[#C2D0D6] hover:bg-[#141F23]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>{item.label}</span>
                </span>
                {badge.count > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10.5px] font-semibold leading-none tabular-nums ${
                      badge.tone === 'amber'
                        ? 'bg-[#D97706] text-white'
                        : 'bg-[#E11D48] text-white'
                    }`}
                  >
                    {badge.count}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-[#1C2A2E] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B151D] border border-[#682135] text-[12px] font-semibold text-[#FDA4AF]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
            {isOwner ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onResetSampleData();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2529] border border-[#2A3B41] text-[12px] text-[#D7E3E7] hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Fleet</span>
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
