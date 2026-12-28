import ky from 'ky';
import { stepUpStore } from '#/stores/stepUpStore';
import { clearActiveAdminQueryClient } from './query-client';

const rawApiUrl = import.meta.env.VITE_API_URL;
if (import.meta.env.PROD && (!rawApiUrl || !rawApiUrl.trim())) {
  console.error('[MindSpace Admin] VITE_API_URL is missing in production build.');
}
const API_BASE_URL = (rawApiUrl || 'http://localhost:4000').replace(/\/+$/, '');

let isRedirectingToLogin = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      isRedirectingToLogin = false;
    }
  });
}

/**
 * Typed HTTP client targeting `/api/v1/admin` on @mindspace/api.
 * On 401 session expiry, always cancels/clears cached operator state and
 * triggers a single redirect to `/login` (reset safely across bfcache restores).
 */
export const adminApi = ky.create({
  prefix: `${API_BASE_URL}/api/v1/admin`,
  credentials: 'include',
  retry: 0,
  timeout: 15_000,
  hooks: {
    afterResponse: [
      ({ response }) => {
        if (response.status === 401 && typeof window !== 'undefined') {
          stepUpStore.complete(false);
          clearActiveAdminQueryClient();
          const normalizedPath = window.location.pathname.replace(/\/+$/, '') || '/';
          if (normalizedPath !== '/login' && !isRedirectingToLogin) {
            isRedirectingToLogin = true;
            window.location.assign('/login');
          }
        }
        return response;
      },
    ],
  },
});
