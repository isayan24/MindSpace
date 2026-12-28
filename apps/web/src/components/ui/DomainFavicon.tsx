import { useState } from 'react';
import {
  Globe,
  FileText,
  Image as ImageIcon,
  Video,
  File,
  FileCode,
  FileSpreadsheet,
  FileArchive,
} from 'lucide-react';
import type { ResourceTypeValue } from '@mindspace/shared';

interface DomainFaviconProps {
  url?: string | null;
  domain?: string | null;
  favicon?: string | null;
  type?: ResourceTypeValue | string;
  className?: string;
  size?: number;
}

export function DomainFavicon({
  url,
  domain: providedDomain,
  favicon: providedFavicon,
  type = 'URL',
  className = '',
  size = 16,
}: DomainFaviconProps) {
  const [error, setError] = useState(false);

  if (type === 'TEXT') {
    return <FileText className={`text-purple-500 shrink-0 ${className}`} style={{ width: size, height: size }} />;
  }

  if (type === 'IMAGE') {
    return <ImageIcon className={`text-emerald-500/80 shrink-0 ${className}`} style={{ width: size, height: size }} />;
  }

  if (type === 'VIDEO') {
    return <Video className={`text-rose-500/80 shrink-0 ${className}`} style={{ width: size, height: size }} />;
  }

  if (type === 'FILE') {
    const dom = (providedDomain || '').toLowerCase();
    const isPdf = url?.toLowerCase().endsWith('.pdf') || dom === 'pdf';
    if (isPdf) {
      return <FileText className={`text-rose-500 shrink-0 ${className}`} style={{ width: size, height: size }} />;
    }
    if (['json', 'js', 'ts', 'jsx', 'tsx', 'py', 'sh', 'html', 'css', 'sql', 'yaml', 'yml'].includes(dom)) {
      return <FileCode className={`text-blue-500 shrink-0 ${className}`} style={{ width: size, height: size }} />;
    }
    if (['csv', 'xlsx', 'xls', 'tsv', 'ods'].includes(dom)) {
      return <FileSpreadsheet className={`text-emerald-500 shrink-0 ${className}`} style={{ width: size, height: size }} />;
    }
    if (['zip', 'rar', '7z', 'tar', 'gz', 'jar'].includes(dom)) {
      return <FileArchive className={`text-amber-600 shrink-0 ${className}`} style={{ width: size, height: size }} />;
    }
    return <File className={`text-amber-500 shrink-0 ${className}`} style={{ width: size, height: size }} />;
  }

  let domain = providedDomain;
  if (!domain && url) {
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // Invalid URL
    }
  }

  // Favicon URL fallback chain
  const faviconUrl =
    providedFavicon ||
    (domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64` : null);

  if (!faviconUrl || error) {
    return <Globe className={`text-[var(--text-muted)] shrink-0 ${className}`} style={{ width: size, height: size }} />;
  }

  return (
    <img
      src={faviconUrl}
      alt=""
      loading="lazy"
      onError={() => setError(true)}
      className={`rounded-xs object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
