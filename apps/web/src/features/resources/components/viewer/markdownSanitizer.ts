import DOMPurify from 'dompurify';
import { marked } from 'marked';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderSafeMarkdownHtml(markdown: string): string {
  if (!markdown) return '';
  if (typeof window === 'undefined') {
    return `<pre class="whitespace-pre-wrap">${escapeHtml(markdown)}</pre>`;
  }
  try {
    const rawHtml = marked.parse(markdown, { gfm: true, breaks: true }) as string;
    return DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
      FORBID_ATTR: ['style'],
    });
  } catch (err) {
    console.error('[TextDocViewer] Markdown parsing error:', err);
    return `<pre class="whitespace-pre-wrap">${escapeHtml(markdown)}</pre>`;
  }
}
