import { useEffect, useState } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { ArrowLeft, LogOut } from 'lucide-react';
import { MindSpaceLogo } from '../../../components/layout/MindSpaceLogo';
import { LogoutModal } from '../../../components/layout/LogoutModal';
import ThemeToggle from '../../../components/ThemeToggle';
import { ToastContainer } from '../../../components/ui/toast/ToastContainer';
import {
  SETTINGS_SECTIONS,
  getSettingsSectionMeta,
  type SettingsTabId,
} from '../settings-registry';

interface SettingsLayoutProps {
  activeTab: SettingsTabId;
  onSelectTab: (tab: SettingsTabId) => void;
  userName?: string | null;
  userEmail?: string | null;
  children: React.ReactNode;
}

export function SettingsLayout({
  activeTab,
  onSelectTab,
  userName,
  userEmail,
  children,
}: SettingsLayoutProps) {
  const router = useRouter();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.history.back();
      return;
    }
    router.navigate({ to: '/' });
  };

  // Escape returns to previous workspace/page when focus is not inside a form control or dialog
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isLogoutOpen) return;
      const target = e.target as HTMLElement | null;
      const isInteractiveInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);
      if (isInteractiveInput) return;
      if (document.querySelector('[role="dialog"]')) return;

      e.preventDefault();
      handleBack();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLogoutOpen, router]);

  const activeSection = getSettingsSectionMeta(activeTab);
  const accountSections = SETTINGS_SECTIONS.filter((s) => s.group === 'account');
  const workspaceSections = SETTINGS_SECTIONS.filter((s) => s.group === 'workspace');

  const renderSectionLink = (section: (typeof SETTINGS_SECTIONS)[number]) => {
    const Icon = section.icon;
    const isActive = section.id === activeTab;
    return (
      <button
        key={section.id}
        type="button"
        onClick={() => onSelectTab(section.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex w-full items-center gap-2.5 rounded-[var(--theme-radius-control)] px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
          isActive
            ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] border-l-2 border-l-[var(--primary)] border border-[var(--border)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] border border-transparent'
        }`}
      >
        <Icon
          className={`h-3.5 w-3.5 shrink-0 ${
            isActive ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
          }`}
          aria-hidden="true"
        />
        <span className="truncate">{section.label}</span>
      </button>
    );
  };

  return (
    <div className="flex min-h-screen md:h-screen md:overflow-hidden w-full flex-col md:flex-row bg-[var(--background)] text-[var(--text-primary)]">
      {/* Desktop Left Settings Rail */}
      <aside className="ds-sidebar hidden md:flex w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] select-none">
        <div className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex h-8 items-center gap-2 rounded-[var(--theme-radius-control)] px-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to MindSpace</span>
          </button>
          <kbd title="Press Escape to go back">ESC</kbd>
        </div>

        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <MindSpaceLogo size={20} className="shrink-0" />
          <div className="min-w-0">
            <div className="font-serif text-base leading-none text-[var(--text-primary)]">
              Settings
            </div>
            {userEmail && (
              <div className="mt-1 truncate font-mono text-[10px] text-[var(--text-muted)]">
                {userEmail}
              </div>
            )}
          </div>
        </div>

        <nav aria-label="Settings sections" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          <div className="space-y-1">
            <div className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Account
            </div>
            {accountSections.map(renderSectionLink)}
          </div>

          <div className="space-y-1">
            <div className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Preferences
            </div>
            {workspaceSections.map(renderSectionLink)}
          </div>
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-[var(--text-primary)]">
              {userName || 'MindSpace Account'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle className="h-7 w-7" />
            <button
              type="button"
              onClick={() => setIsLogoutOpen(true)}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[#e86a5e] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header & Tab Strip */}
      <header className="md:hidden border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="flex h-12 items-center justify-between px-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex h-8 items-center gap-1.5 rounded-[var(--theme-radius-control)] px-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <Link
            to="/"
            className="flex items-center gap-1.5 text-sm font-serif text-[var(--text-primary)]"
          >
            <MindSpaceLogo size={18} />
            <span>Settings</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle className="h-7 w-7" />
            <button
              type="button"
              onClick={() => setIsLogoutOpen(true)}
              aria-label="Sign out"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--theme-radius-control)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[#e86a5e] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <nav
          aria-label="Settings sections"
          className="flex items-center gap-1 border-t border-[var(--border-subtle)] px-3 py-2 overflow-x-auto"
        >
          {SETTINGS_SECTIONS.map((section) => {
            const Icon = section.icon;
            const isActive = section.id === activeTab;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSelectTab(section.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--theme-radius-control)] px-3 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                    : 'border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{section.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="ds-sheet flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
            <div className="mb-6 border-b border-[var(--border)] pb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h1 className="font-serif text-3xl font-normal tracking-tight text-[var(--text-primary)]">
                  {activeSection.label}
                </h1>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {activeSection.description}
                </p>
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Settings / {activeSection.label}
              </div>
            </div>

            {children}
          </div>
        </div>
      </main>

      <LogoutModal isOpen={isLogoutOpen} onClose={() => setIsLogoutOpen(false)} />
      <ToastContainer />
    </div>
  );
}
