import { useState, useEffect, useMemo } from 'react';
import { renderSafeMarkdownHtml } from './markdownSanitizer';
import {
  resolveMediaUrl,
  getFileExtension,
  type ResourceItem,
} from '../../../../lib/api';
import { fetchMedia } from '../../../../lib/media-fetch';
import { ViewerCenterPortal } from './ViewerSlotContext';
import {
  Loader2,
  AlertCircle,
  Eye,
  Code2,
} from 'lucide-react';

export interface TextDocViewerProps {
  resource: ResourceItem;
  className?: string;
}

export function TextDocViewer({ resource, className = '' }: TextDocViewerProps) {
  const fileUrl = resolveMediaUrl(resource);
  const [content, setContent] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('preview');

  const ext = getFileExtension(resource) || 'txt';
  const isCsv = ext === 'csv';
  const isMarkdown = ext === 'md' || ext === 'markdown';

  useEffect(() => {
    let active = true;

    if (resource.textContent) {
      setContent(resource.textContent);
      setErrorMessage(null);
      setIsLoading(false);
      return;
    }

    if (!fileUrl) {
      setErrorMessage('No valid file URL available.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    const abortController = new AbortController();

    fetchMedia(fileUrl, { signal: abortController.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        setContent(text);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setErrorMessage(err.message || 'Failed to load text document.');
        setIsLoading(false);
      });

    return () => {
      active = false;
      abortController.abort();
    };
  }, [fileUrl, resource.textContent]);

  const lines = useMemo(() => content.split('\n'), [content]);
  const lineCount = lines.length;
  const wordCount = useMemo(() => content.trim().split(/\s+/).filter(Boolean).length, [content]);

  // Parse markdown into sanitized rich HTML
  const parsedMarkdownHtml = useMemo(() => {
    if (!isMarkdown || !content) return '';
    return renderSafeMarkdownHtml(content);
  }, [isMarkdown, content]);

  return (
    <div className={`flex flex-col h-full w-full overflow-hidden bg-transparent ${className}`}>
      {/* 1. Contextual Center Controls Hoisted to Canvas Topbar */}
      <ViewerCenterPortal>
        <div className="flex items-center gap-2.5 animate-in fade-in duration-150">
          {isMarkdown ? (
            <>
              {/* Segmented View Mode Switcher */}
              <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs font-medium shadow-2xs">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    viewMode === 'preview'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  title="Formatted Markdown Preview"
                >
                  <Eye className="h-3.5 w-3.5 text-blue-500" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('raw')}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    viewMode === 'raw'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  title="Raw Markdown Source"
                >
                  <Code2 className="h-3.5 w-3.5 text-purple-500" />
                  <span>Raw</span>
                </button>
              </div>

              <span className="text-[11px] text-[var(--text-muted)] hidden md:inline">
                {lineCount} lines • {wordCount} words
              </span>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="flex h-5 items-center px-1.5 font-mono font-bold uppercase rounded bg-[var(--primary)]/10 text-[var(--primary)] text-[10px] border border-[var(--primary)]/20">
                {ext}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {lineCount} lines • {wordCount} words
              </span>
            </div>
          )}
        </div>
      </ViewerCenterPortal>

      {/* 2. Main Reading Stage (Full Height, No Double Topbar) */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center">
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-[var(--text-muted)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--primary)]" />
            <p className="text-xs font-medium">Loading document content...</p>
          </div>
        )}

        {errorMessage && (
          <div className="flex flex-col items-center justify-center h-64 max-w-md text-center gap-4 p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <AlertCircle className="h-8 w-8 text-rose-500" />
            <p className="text-xs text-[var(--text-muted)]">{errorMessage}</p>
          </div>
        )}

        {!isLoading && !errorMessage && (
          <div className="w-full max-w-4xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 shadow-sm transition-all duration-150">
            {isCsv ? (
              <CsvTableViewer rawCsv={content} />
            ) : isMarkdown && viewMode === 'preview' ? (
              /* Rich Formatted Markdown Preview */
              <div
                className="prose prose-base dark:prose-invert max-w-none text-[var(--text-primary)] leading-relaxed
                  prose-headings:font-bold prose-headings:tracking-tight prose-headings:text-[var(--text-primary)]
                  prose-h1:text-2xl sm:prose-h1:text-3xl prose-h1:border-b prose-h1:border-[var(--border-subtle)] prose-h1:pb-3 prose-h1:mb-6
                  prose-h2:text-xl sm:prose-h2:text-2xl prose-h2:border-b prose-h2:border-[var(--border-subtle)] prose-h2:pb-2 prose-h2:mt-8 prose-h2:mb-4
                  prose-h3:text-lg sm:prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-3
                  prose-p:leading-relaxed prose-p:my-3
                  prose-pre:bg-[var(--surface-subtle)] prose-pre:border prose-pre:border-[var(--border)] prose-pre:rounded-xl prose-pre:p-4 prose-pre:my-4 prose-pre:shadow-2xs
                  prose-code:font-mono prose-code:text-xs prose-code:bg-[var(--surface-subtle)] prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md prose-code:before:content-none prose-code:after:content-none
                  prose-pre:prose-code:bg-transparent prose-pre:prose-code:p-0
                  prose-blockquote:border-l-4 prose-blockquote:border-[var(--primary)] prose-blockquote:bg-[var(--surface-subtle)]/40 prose-blockquote:py-1.5 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic
                  prose-table:border-collapse prose-th:border-b prose-th:border-[var(--border)] prose-th:p-2.5 prose-td:border-b prose-td:border-[var(--border-subtle)] prose-td:p-2.5
                  prose-a:text-[var(--primary)] prose-a:underline hover:prose-a:opacity-80
                  prose-ul:list-disc prose-ul:my-3 prose-ol:list-decimal prose-ol:my-3 prose-li:my-1"
                dangerouslySetInnerHTML={{ __html: parsedMarkdownHtml }}
              />
            ) : (
              /* Raw Source View (for code, txt, or raw markdown mode) */
              <div className="font-mono text-xs text-[var(--text-primary)] leading-relaxed overflow-x-auto">
                <table className="w-full border-collapse">
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr key={`line-${idx}`} className="hover:bg-[var(--surface-hover)]">
                        <td className="w-12 pr-4 select-none text-right font-mono text-[10px] text-[var(--text-muted)] opacity-60">
                          {idx + 1}
                        </td>
                        <td className="whitespace-pre">{line}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CsvTableViewer({ rawCsv }: { rawCsv: string }) {
  const [visibleLimit, setVisibleLimit] = useState(200);
  useEffect(() => {
    setVisibleLimit(200);
  }, [rawCsv]);
  const lines = rawCsv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return <p className="text-xs text-[var(--text-muted)]">Empty CSV file</p>;
  }

  // Robust RFC-4180 CSV parser handling double-quoted cells and escaped "" quotes
  const parseRow = (rowStr: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < rowStr.length; i++) {
      const char = rowStr[i];
      if (char === '"') {
        if (inQuotes && rowStr[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = parseRow(lines[0]);
  const totalDataRows = Math.max(0, lines.length - 1);
  const rows = lines.slice(1, 1 + visibleLimit).map(parseRow);
  const remainingRows = Math.max(0, totalDataRows - rows.length);

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
        <table className="w-full text-left text-xs border-collapse divide-y divide-[var(--border)]">
          <thead className="bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-semibold">
            <tr>
              {headers.map((h, i) => (
                <th key={`h-${i}`} className="p-2.5 truncate max-w-xs border-r border-[var(--border-subtle)] last:border-r-0">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)]">
            {rows.map((row, rowIdx) => (
              <tr key={`row-${rowIdx}`} className="hover:bg-[var(--surface-hover)] transition-colors">
                {row.map((cell, cellIdx) => (
                  <td key={`cell-${cellIdx}`} className="p-2.5 truncate max-w-xs border-r border-[var(--border-subtle)] last:border-r-0 font-mono text-[11px]">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remainingRows > 0 && (
        <div className="flex items-center justify-between px-1 text-xs text-[var(--text-muted)]">
          <span>
            Showing {rows.length} of {totalDataRows} rows
          </span>
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 200)}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
          >
            Load next {Math.min(200, remainingRows)} rows
          </button>
        </div>
      )}
    </div>
  );
}
