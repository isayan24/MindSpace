import type {
  UpdateUserPreferencesInput,
  UserPreferencesInput,
} from '@mindspace/validation';
import { apiClient } from './repository/http-repository';

interface ApiResponse<T> {
  data: T;
}

export interface UserProfileAccount {
  id: string;
  providerId: string;
  accountId: string;
  createdAt: string;
}

export interface UserProfileSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface UserProfileStats {
  workspaces: number;
  containers: number;
  resources: number;
}

export interface UserProfileData {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    createdAt: string;
  };
  accounts: UserProfileAccount[];
  sessions: UserProfileSession[];
  stats: UserProfileStats;
  preferences: UserPreferencesInput;
}

export const usersApi = {
  getProfile: (): Promise<UserProfileData> =>
    apiClient
      .get('users/me/profile')
      .json<ApiResponse<UserProfileData>>()
      .then((res) => res.data),

  revokeSession: (sessionId: string): Promise<{ success: boolean }> =>
    apiClient
      .delete(`users/me/sessions/${sessionId}`)
      .json<ApiResponse<{ success: boolean }>>()
      .then((res) => res.data),

  revokeOtherSessions: (): Promise<{ revokedCount: number }> =>
    apiClient
      .post('users/me/sessions/revoke-others')
      .json<ApiResponse<{ revokedCount: number }>>()
      .then((res) => res.data),

  getPreferences: (): Promise<UserPreferencesInput> =>
    apiClient
      .get('users/me/preferences')
      .json<ApiResponse<UserPreferencesInput>>()
      .then((res) => res.data),

  updatePreferences: (
    patch: UpdateUserPreferencesInput,
  ): Promise<UserPreferencesInput> =>
    apiClient
      .patch('users/me/preferences', { json: patch })
      .json<ApiResponse<UserPreferencesInput>>()
      .then((res) => res.data),
};
