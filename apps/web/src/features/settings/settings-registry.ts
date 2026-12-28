import type { LucideIcon } from 'lucide-react';
import { User, Palette } from 'lucide-react';

export type SettingsTabId = 'profile' | 'appearance';

export interface SettingsSectionMeta {
  id: SettingsTabId;
  label: string;
  description: string;
  group: 'account' | 'workspace';
  icon: LucideIcon;
}

export const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    id: 'profile',
    label: 'Profile',
    description: 'Account identity, connected providers, and active sessions',
    group: 'account',
    icon: User,
  },
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Design system, color mode, accents, and atmosphere',
    group: 'workspace',
    icon: Palette,
  },
];

export function resolveSettingsTab(tab: unknown): SettingsTabId {
  if (tab === 'appearance' || tab === 'profile') {
    return tab;
  }
  return 'profile';
}

export function getSettingsSectionMeta(id: SettingsTabId): SettingsSectionMeta {
  return SETTINGS_SECTIONS.find((s) => s.id === id) ?? SETTINGS_SECTIONS[0];
}
