import type { JSONContent } from '@tiptap/react';
import type { ResourceItem, ResourceMetadata } from '../../../lib/repository/types';

export type NoteFormat = 'tiptap-json' | 'html' | 'markdown' | 'plain';

export const EMPTY_NOTE_DOC: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

export interface ParsedNoteDocument {
  doc: JSONContent;
  format: NoteFormat;
  isLegacy: boolean;
}

function isValidTiptapDoc(value: unknown): value is JSONContent {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return candidate.type === 'doc' && (candidate.content === undefined || Array.isArray(candidate.content));
}

function textToTiptapDoc(text: string): JSONContent {
  const normalized = text.replace(/\r\n/g, '\n');
  if (!normalized.trim()) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }

  const lines = normalized.split('\n');
  return {
    type: 'doc',
    content: lines.map((line) =>
      line.length > 0
        ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
        : { type: 'paragraph' }
    ),
  };
}

/**
 * Parses a `TEXT` resource's stored `textContent` into a safe Tiptap `JSONContent`
 * document. Handles canonical `tiptap-json` notes as well as legacy plain text,
 * Markdown, or HTML strings without throwing on corrupt payloads.
 */
export function parseNoteDocument(
  resource: Pick<ResourceItem, 'textContent' | 'metadata'> | null | undefined
): ParsedNoteDocument {
  const raw = resource?.textContent ?? '';
  const meta = (resource?.metadata ?? {}) as ResourceMetadata & { noteFormat?: unknown };
  const declaredFormat = typeof meta.noteFormat === 'string' ? meta.noteFormat : null;

  if (!raw || !raw.trim()) {
    return {
      doc: { type: 'doc', content: [{ type: 'paragraph' }] },
      format: declaredFormat === 'tiptap-json' ? 'tiptap-json' : 'plain',
      isLegacy: declaredFormat !== 'tiptap-json',
    };
  }

  // Try parsing as Tiptap JSON when declared or when content looks like a doc JSON object
  const looksLikeJson = raw.trimStart().startsWith('{');
  if (declaredFormat === 'tiptap-json' || looksLikeJson) {
    try {
      const parsed = JSON.parse(raw);
      if (isValidTiptapDoc(parsed)) {
        return {
          doc: parsed,
          format: 'tiptap-json',
          isLegacy: false,
        };
      }
    } catch {
      // Fall through to plain text fallback
    }
  }

  // Legacy plain text / markdown / HTML fallback: preserve text safely without raw HTML injection
  if (declaredFormat === 'html' || /<\/?[a-z][\s\S]*>/i.test(raw)) {
    const stripped = raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
    return {
      doc: textToTiptapDoc(stripped),
      format: 'html',
      isLegacy: true,
    };
  }

  return {
    doc: textToTiptapDoc(raw),
    format: declaredFormat === 'markdown' ? 'markdown' : 'plain',
    isLegacy: true,
  };
}

/**
 * Serializes a Tiptap document to JSON string for persistence in `resource.textContent`.
 */
export function serializeNoteDocument(doc: JSONContent): string {
  return JSON.stringify(doc);
}

/**
 * Recursively extracts readable plain text from a Tiptap `JSONContent` tree
 * (used for folder card excerpts, word counts, and search previews).
 */
export function extractNotePlainTextFromDoc(node: JSONContent | null | undefined): string {
  if (!node || typeof node !== 'object') return '';

  const parts: string[] = [];

  if (typeof node.text === 'string') {
    parts.push(node.text);
  }

  if (node.type === 'hardBreak') {
    parts.push('\n');
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const childText = extractNotePlainTextFromDoc(child);
      if (childText) {
        parts.push(childText);
      }
    }
  }

  const joined = parts.join(node.type === 'doc' ? '\n' : '');
  return joined;
}

/**
 * Returns a clean, single-line plain-text excerpt from any `TEXT` resource's
 * stored `textContent` (never leaking raw JSON or HTML tags onto cards).
 */
export function extractNotePreviewText(
  rawContent: string | null | undefined,
  maxLength = 160
): string {
  if (!rawContent || !rawContent.trim()) return '';

  let text = rawContent;
  const trimmed = rawContent.trim();

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (isValidTiptapDoc(parsed)) {
        text = extractNotePlainTextFromDoc(parsed);
      }
    } catch {
      // Keep original text
    }
  } else if (/<\/?[a-z][\s\S]*>/i.test(trimmed)) {
    text = trimmed.replace(/<[^>]+>/g, ' ');
  }

  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

/**
 * Counts words in a Tiptap document.
 */
export function countNoteWords(doc: JSONContent | null | undefined): number {
  const plain = extractNotePlainTextFromDoc(doc).trim();
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}
