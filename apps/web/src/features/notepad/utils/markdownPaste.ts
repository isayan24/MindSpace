import { Marked, Renderer } from 'marked';

/**
 * Escapes HTML special characters so raw HTML inside pasted plain text
 * can never be interpreted as live markup or event handlers.
 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Creates a hardened `marked` instance that escapes any raw HTML tokens
 * while preserving GFM formatting (headings, bold, lists, tables, code, links).
 */
function createSafeMarked(): Marked {
  const renderer = new Renderer();

  // Neutralize any raw HTML embedded in pasted text (e.g. <script>, <img onerror=...>)
  renderer.html = ({ text }) => escapeHtml(text);

  // Allow only safe link protocols to match Tiptap's Link extension validation
  renderer.link = function ({ href, title, tokens }) {
    const inner = this.parser.parseInline(tokens);
    const trimmed = (href || '').trim();
    if (!/^(https?:|mailto:)/i.test(trimmed)) {
      return inner;
    }
    const safeHref = escapeHtml(trimmed);
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return `<a href="${safeHref}"${titleAttr}>${inner}</a>`;
  };

  return new Marked({
    gfm: true,
    breaks: true,
    renderer,
  });
}

const safeMarked = createSafeMarked();

// Block-level Markdown signals (checked line-by-line)
const BLOCK_PATTERNS: RegExp[] = [
  /^#{1,6}\s+\S/m, // Headings: # H1 .. ###### H6
  /^```/m, // Fenced code blocks
  /^(\*{3,}|-{3,}|_{3,})\s*$/m, // Horizontal rule
  /^>\s+\S/m, // Blockquote
  /^[-*+]\s+\[[ xX]\]\s+\S/m, // GFM task list item
];

// Multi-line or strong inline signals
const LIST_LINE_PATTERN = /^(?:[-*+]|\d+\.)\s+\S/m;
const INLINE_SIGNALS: RegExp[] = [
  /\*\*[^*\n]+\*\*/, // Bold **text**
  /`[^`\n]+`/, // Inline code `code`
  /\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)/, // Markdown link [text](https://...)
  /~~[^~\n]+~~/, // Strikethrough ~~text~~
];

/**
 * Conservatively detects whether pasted plain text contains Markdown syntax
 * worth converting into rich Tiptap nodes, while avoiding false positives on
 * normal prose, URLs, file paths, or single hyphenated sentences.
 */
export function looksLikeMarkdown(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const text = raw.replace(/\r\n/g, '\n').trim();
  if (text.length < 3) return false;

  // Any explicit block-level marker (heading, code fence, hr, blockquote, task item)
  if (BLOCK_PATTERNS.some((re) => re.test(text))) {
    return true;
  }

  // Strong inline syntax (**bold**, `code`, [link](url), ~~strike~~)
  if (INLINE_SIGNALS.some((re) => re.test(text))) {
    return true;
  }

  // Two or more list items (prevents converting a single line like "- note")
  const lines = text.split('\n');
  let listCount = 0;
  for (const line of lines) {
    if (LIST_LINE_PATTERN.test(line)) {
      listCount++;
      if (listCount >= 2) return true;
    }
  }

  return false;
}

/**
 * Converts `marked`'s GFM task-list output into Tiptap's expected
 * `data-type="taskList"` / `data-type="taskItem"` markup.
 */
export function transformTaskListsForTiptap(html: string): string {
  // Replace checkbox list items with Tiptap taskItem markup
  let output = html.replace(
    /<li>\s*<input\s+([^>]*?)type="checkbox"([^>]*?)>\s*/gi,
    (_match, before: string, after: string) => {
      const attrs = `${before} ${after}`;
      const checked = /\bchecked\b/i.test(attrs);
      return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}">`;
    }
  );

  // Promote any <ul> containing a taskItem into <ul data-type="taskList">
  output = output.replace(
    /<ul>(\s*<li data-type="taskItem")/gi,
    '<ul data-type="taskList">$1'
  );

  return output;
}

/**
 * Parses pasted Markdown text into XSS-safe HTML compatible with Tiptap's
 * StarterKit, Link, and TaskList/TaskItem extensions.
 */
export function markdownToSafeTiptapHtml(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const rendered = safeMarked.parse(normalized);
  if (typeof rendered !== 'string') {
    return '';
  }
  return transformTaskListsForTiptap(rendered);
}
