import { describe, it, expect } from 'vitest';
import { validateSafeUrl } from './ssrf.js';

describe('validateSafeUrl SSRF protection', () => {
  it.each([
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/',
    'http://192.168.1.1/',
    'http://172.16.0.1/',
    'http://localhost/',
    'http://localhost./',
    'http://service.internal./',
    'http://[::1]/',
    'http://[::]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:169.254.169.254]/',
    'http://[::ffff:7f00:1]/',
    'http://[::ffff:a9fe:a9fe]/',
    'http://[fc00::1]/',
    'http://[fd12:3456::1]/',
    'http://[fe80::1]/',
    'http://[64:ff9b::127.0.0.1]/',
    'http://[2002:7f00:0001::]/',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
  ])('rejects unsafe URL %s', async (url) => {
    await expect(validateSafeUrl(url)).rejects.toThrow();
  });

  it('allows public IPv4 literal URLs', async () => {
    const parsed = await validateSafeUrl('https://93.184.216.34/page');
    expect(parsed.hostname).toBe('93.184.216.34');
  });
});
