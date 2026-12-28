import { useQuery } from '@tanstack/react-query';
import { HTTPError } from 'ky';
import type { AdminPermission, AdminRole } from '@mindspace/shared';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';

export interface AdminMeResponse {
  data: {
    user: {
      id: string;
      email: string;
      username: string | null;
      name: string;
      role: AdminRole;
      twoFactorEnabled: boolean;
    };
    permissions: readonly AdminPermission[];
    mfaRequired: boolean;
    session: {
      id: string;
      expiresAt: string;
      stepUpValidUntil: string;
    };
  };
}

export interface AdminApiErrorShape {
  error?: {
    code?: string;
    message?: string;
  };
}

function fallbackMessageForStatus(status: number): string {
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to access this resource.';
  if (status === 404) return 'The requested resource was not found.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return 'Service temporarily unavailable. Please try again.';
  return 'Request could not be completed. Please try again.';
}

export async function parseApiError(
  error: unknown,
): Promise<{ code: string; message: string; status?: number }> {
  if (error instanceof HTTPError) {
    const status = error.response.status;
    try {
      const body = (await error.response.clone().json()) as AdminApiErrorShape;
      return {
        code: body.error?.code || (status === 401 ? 'UNAUTHORIZED' : `HTTP_${status}`),
        message: body.error?.message || fallbackMessageForStatus(status),
        status,
      };
    } catch {
      return {
        code: status === 401 ? 'UNAUTHORIZED' : `HTTP_${status}`,
        message: fallbackMessageForStatus(status),
        status,
      };
    }
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred. Please try again.',
  };
}

export function useAdminSession() {
  return useQuery({
    queryKey: adminKeys.me(),
    queryFn: ({ signal }) => adminApi.get('me', { signal }).json<AdminMeResponse>(),
    retry: false,
    staleTime: 15_000,
    gcTime: 60_000,
  });
}
