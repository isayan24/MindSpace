import { createAuthClient } from 'better-auth/react';
import { adminClient, twoFactorClient, usernameClient } from 'better-auth/client/plugins';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

/**
 * Isolated Better Auth client for MindSpace Admin.
 * Connects strictly to `/api/admin-auth` (email/username + password + TOTP MFA; NO Google OAuth).
 */
export const adminAuthClient = createAuthClient({
  baseURL: API_BASE_URL,
  basePath: '/api/admin-auth',
  fetchOptions: {
    credentials: 'include',
  },
  plugins: [usernameClient(), adminClient(), twoFactorClient()],
});
