import { describe, expect, it } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { buildAdminAuthHeaders, normalizeAdminAuthPathname } from './admin-auth.routes.js';
import { ADMIN_CLIENT_IP_HEADER } from '../../lib/admin-auth.js';
import { envSchema } from '../../config/env.js';

describe('admin path decoding & TRUST_PROXY validation', () => {
  it('decodes percent-encoded paths, resolves dot segments, and strips duplicate/trailing slashes', () => {
    expect(normalizeAdminAuthPathname('/api/admin-auth/two-factor/%64isable/')).toBe(
      '/api/admin-auth/two-factor/disable',
    );
    expect(normalizeAdminAuthPathname('/api/admin-auth/foo/../admin/list-users')).toBe(
      '/api/admin-auth/admin/list-users',
    );
    expect(normalizeAdminAuthPathname('/api/admin-auth/foo/%2e%2e/two-factor/disable')).toBe(
      '/api/admin-auth/two-factor/disable',
    );
    expect(normalizeAdminAuthPathname('/api/admin-auth/x\\..\\two-factor\\disable')).toBe(
      '/api/admin-auth/two-factor/disable',
    );
    expect(normalizeAdminAuthPathname('/api/admin-auth//update-user///')).toBe(
      '/api/admin-auth/update-user',
    );
    expect(normalizeAdminAuthPathname('/api/admin-auth/%E0%A4%A')).toBeNull();
  });

  it('strips spoofable proxy IP headers and injects Fastify-evaluated request.ip', () => {
    const req = {
      ip: '203.0.113.42',
      headers: {
        host: 'api.example.com',
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '5.6.7.8',
        forwarded: 'for=9.9.9.9',
        'cf-connecting-ip': '10.10.10.10',
        'true-client-ip': '11.11.11.11',
        'x-client-ip': '12.12.12.12',
        [ADMIN_CLIENT_IP_HEADER]: 'spoofed',
        'content-length': '99',
        origin: 'https://admin.example.com',
      },
    } as unknown as FastifyRequest;

    const headers = buildAdminAuthHeaders(req);
    expect(headers.get('x-forwarded-for')).toBeNull();
    expect(headers.get('x-real-ip')).toBeNull();
    expect(headers.get('forwarded')).toBeNull();
    expect(headers.get('cf-connecting-ip')).toBeNull();
    expect(headers.get('true-client-ip')).toBeNull();
    expect(headers.get('x-client-ip')).toBeNull();
    expect(headers.get('content-length')).toBeNull();
    expect(headers.get(ADMIN_CLIENT_IP_HEADER)).toBe('203.0.113.42');
    expect(headers.get('origin')).toBe('https://admin.example.com');
  });

  it('rejects numeric or blind true (case-insensitive) TRUST_PROXY in production', () => {
    const base = {
      NODE_ENV: 'production',
      SESSION_SECRET: 's'.repeat(40),
      BETTER_AUTH_SECRET: 'a'.repeat(40),
      ADMIN_BETTER_AUTH_SECRET: 'b'.repeat(40),
    };
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: '1' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: 'true' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: 'TRUE' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: '10.0.0.0/8, 172.16.0.1' }).success).toBe(true);
    expect(envSchema.safeParse({ ...base, TRUST_PROXY: 'false' }).success).toBe(true);
  });
});
