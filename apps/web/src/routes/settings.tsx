import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useSession } from '../lib/auth-client';
import { useThemeCloudSync } from '../hooks/useTheme';
import { AppLoadingScreen } from '../components/layout/AppLoadingScreen';
import { MindSpaceLogo } from '../components/layout/MindSpaceLogo';
import ThemeToggle from '../components/ThemeToggle';
import {
  SettingsLayout,
  ProfileSettingsPanel,
  AppearanceSettingsPanel,
  resolveSettingsTab,
  type SettingsTabId,
} from '../features/settings';

interface SettingsSearchParams {
  tab?: SettingsTabId;
}

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): SettingsSearchParams => ({
    tab:
      search.tab === 'appearance' || search.tab === 'profile'
        ? search.tab
        : undefined,
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activeTab = resolveSettingsTab(search.tab);

  useThemeCloudSync(Boolean(session?.user));

  if (isPending) {
    return <AppLoadingScreen />;
  }

  if (!session?.user) {
    return (
      <div className="bg-sky bg-drafting-grid relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="absolute right-6 top-6 z-10">
          <ThemeToggle variant="segmented" />
        </div>

        <div className="reg-plate relative z-10 w-full max-w-sm p-8 text-center">
          <h1 className="flex items-center justify-center gap-2 font-serif text-3xl font-normal tracking-[-0.01em] text-[var(--text-primary)]">
            <MindSpaceLogo size={34} className="shrink-0" />
            <span>
              Mind<em className="text-[var(--primary)]">Space</em>
            </span>
          </h1>
          <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
            Sign in to view your account profile, active sessions, and synced appearance settings.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link to="/login" className="btn-editorial w-full">
              Sign In to MindSpace
            </Link>
            <Link to="/" className="btn-editorial-ghost w-full">
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSelectTab = (tab: SettingsTabId) => {
    navigate({
      to: '/settings',
      search: { tab },
    });
  };

  return (
    <SettingsLayout
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      userName={session.user.name}
      userEmail={session.user.email}
    >
      {activeTab === 'appearance' ? (
        <AppearanceSettingsPanel />
      ) : (
        <ProfileSettingsPanel />
      )}
    </SettingsLayout>
  );
}
