import { describe, it, expect } from 'vitest';
import { escapeHtml, renderSafeMarkdownHtml } from './markdownSanitizer';

describe('markdownSanitizer', () => {
  it('escapes HTML special characters including quotes', () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> & test`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; test'
    );
  });

  it('returns empty string for empty markdown', () => {
    expect(renderSafeMarkdownHtml('')).toBe('');
  });

  it('does not allow raw script tags or event handler payloads in non-DOM fallback', () => {
    const payload = '# Hello\n\n<script>alert(1)</script><img src=x onerror=alert(1)>';
    const html = renderSafeMarkdownHtml(payload);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x onerror=');
  });
});
