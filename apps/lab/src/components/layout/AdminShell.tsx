import { useState, type ReactNode } from 'react';
import { adminToast } from '#/stores/toastStore';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Database,
  HardDrive,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { useAdminSession } from '#/features/auth/useAdminSession';
import { signOutAdmin } from '#/components/guards/AdminAuthGuard';
import { sidebarStore, useSidebarCollapsed } from '#/stores/sidebarStore';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/users', label: 'Users', icon: Users, exact: false },
  { to: '/sessions', label: 'Sessions', icon: Smartphone, exact: false },
  { to: '/audit', label: 'Audit Log', icon: ScrollText, exact: false },
  { to: '/system', label: 'System Health', icon: Activity, exact: false },
  { to: '/storage', label: 'Storage', icon: HardDrive, exact: false },
  { to: '/sync', label: 'Sync Ops', icon: Database, exact: false },
  { to: '/settings', label: 'Settings', icon: Settings, exact: false },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const collapsed = useSidebarCollapsed();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data } = useAdminSession();
  const user = data?.data.user;

  return (
    <div className="min-h-screen flex bg-[var(--ms-bg-canvas)] text-[var(--ms-text-primary)]">
      {/* Sidebar */}
      <aside
        className={`sticky top-0 h-screen flex flex-col border-r border-[var(--ms-border-default)] bg-[var(--ms-bg-shell)] transition-[width] duration-150 ${
          collapsed ? 'w-[64px]' : 'w-[248px]'
        }`}
      >
        <div className="h-[56px] flex items-center justify-between px-3 border-b border-[var(--ms-border-subtle)]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-primary-subtle)] text-[var(--ms-primary)] border border-[var(--ms-border-default)]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--ms-text-primary)]">
                  MindSpace
                </div>
                <div className="truncate text-[11px] text-[var(--ms-text-muted)]">Admin Console</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => sidebarStore.toggle()}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden sm:inline-flex h-6 w-6 items-center justify-center rounded-[var(--ms-radius-sm)] text-[var(--ms-text-muted)] hover:bg-[var(--ms-bg-hover)] hover:text-[var(--ms-text-primary)]"
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, exact }) => {
            const isActive = exact ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                title={collapsed ? label : undefined}
                className={`flex items-center gap-2.5 rounded-[var(--ms-radius-md)] px-2.5 h-9 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--ms-primary-subtle)] text-[var(--ms-text-primary)] border border-[var(--ms-primary)]/30'
                    : 'text-[var(--ms-text-secondary)] border border-transparent hover:bg-[var(--ms-bg-hover)] hover:text-[var(--ms-text-primary)]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[var(--ms-primary)]' : ''}`} />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--ms-border-subtle)] p-2">
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              if (signingOut) return;
              setSigningOut(true);
              try {
                await signOutAdmin();
                await navigate({ to: '/login' });
              } catch (err) {
                adminToast.error(
                  'Sign out failed',
                  err instanceof Error ? err.message : 'Please check your connection and try again.',
                );
              } finally {
                setSigningOut(false);
              }
            }}
            className="flex w-full items-center gap-2.5 rounded-[var(--ms-radius-md)] px-2.5 h-9 text-[13px] font-medium text-[var(--ms-text-secondary)] hover:bg-[var(--ms-bg-hover)] hover:text-[var(--ms-danger-text)] transition-colors disabled:opacity-50"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-[56px] flex items-center justify-between gap-4 border-b border-[var(--ms-border-default)] bg-[var(--ms-bg-shell)]/90 px-6 backdrop-blur">
          <div className="text-[12px] font-medium text-[var(--ms-text-muted)]">
            Control Plane
          </div>
          {user && (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center rounded-[var(--ms-radius-sm)] border border-[var(--ms-primary)]/30 bg-[var(--ms-primary-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ms-text-primary)]">
                {user.role}
              </span>
              <span
                className={`inline-flex items-center rounded-[var(--ms-radius-sm)] px-2 py-0.5 text-[11px] font-medium ${
                  user.twoFactorEnabled
                    ? 'bg-[var(--ms-success-bg)] text-[var(--ms-success-text)]'
                    : 'bg-[var(--ms-warning-bg)] text-[var(--ms-warning-text)]'
                }`}
              >
                {user.twoFactorEnabled ? 'MFA On' : 'MFA Off'}
              </span>
              <span className="hidden sm:inline text-[13px] text-[var(--ms-text-secondary)]">
                {user.name}
              </span>
            </div>
          )}
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
