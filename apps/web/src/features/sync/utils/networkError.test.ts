import { describe, it, expect } from 'vitest';
import { isNetworkError } from './networkError';

describe('isNetworkError', () => {
  it('returns true for common Node.js network error codes', () => {
    expect(isNetworkError({ code: 'ENOTFOUND' })).toBe(true);
    expect(isNetworkError({ code: 'EAI_AGAIN' })).toBe(true);
    expect(isNetworkError({ code: 'ENETUNREACH' })).toBe(true);
    expect(isNetworkError({ code: 'EHOSTUNREACH' })).toBe(true);
    expect(isNetworkError({ code: 'ECONNREFUSED' })).toBe(true);
    expect(isNetworkError({ code: 'ECONNRESET' })).toBe(true);
    expect(isNetworkError({ code: 'ETIMEDOUT' })).toBe(true);
    expect(isNetworkError({ code: 'ERR_INTERNET_DISCONNECTED' })).toBe(true);
  });

  it('returns true for errors with cause containing network codes', () => {
    const error = new Error('fetch failed');
    (error as any).cause = { code: 'ENOTFOUND' };
    expect(isNetworkError(error)).toBe(true);
  });

  it('returns true for browser and fetch error messages', () => {
    expect(isNetworkError(new Error('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('TypeError: fetch failed'))).toBe(true);
    expect(isNetworkError(new Error('Network error occurred'))).toBe(true);
    expect(isNetworkError(new Error('getaddrinfo ENOTFOUND secondbrain-f35w.onrender.com'))).toBe(true);
  });

  it('returns false for null, undefined, or application HTTP errors', () => {
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
    expect(isNetworkError(new Error('HTTP 401 Unauthorized'))).toBe(false);
    expect(isNetworkError(new Error('HTTP 500 Internal Server Error'))).toBe(false);
    expect(isNetworkError(new Error('Invalid JSON payload'))).toBe(false);
  });
});
