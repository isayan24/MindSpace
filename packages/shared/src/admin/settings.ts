export const USER_RESTRICTIONS = [
  'READ_ONLY',
  'NO_UPLOADS',
  'NO_SYNC',
  'NO_URL_SCRAPE',
] as const;

export type UserRestriction = (typeof USER_RESTRICTIONS)[number];

export const SYSTEM_SETTING_KEYS = [
  'signups_enabled',
  'maintenance_mode',
  'maintenance_message',
  'uploads_enabled',
  'default_storage_quota_bytes',
  'min_desktop_version',
] as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[number];

export const CRITICAL_SETTING_KEYS: readonly SystemSettingKey[] = [
  'signups_enabled',
  'maintenance_mode',
];
