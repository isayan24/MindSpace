import { useState, useEffect, useRef, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  X,
  FileSpreadsheet,
  FileCode,
  FileArchive,
  File,
  AlertCircle,
} from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { SaveLocationPicker } from '../SaveLocationPicker';
import { uploadQueueStore, MAX_FILE_SIZE } from '../../stores/uploadQueueStore';
import type { ResourceItem } from '../../../../lib/api';

export interface SaveFileDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  parentNodeId?: string | null;
  initialFiles?: File[] | null;
  onSuccess?: (resource?: ResourceItem) => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getFileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return <FileText className="h-5 w-5 text-rose-500" />;
  if (['xlsx', 'xls', 'csv'].includes(ext)) return <FileSpreadsheet className="h-5 w-5 text-emerald-600" />;
  if (['js', 'ts', 'jsx', 'tsx', 'py', 'json', 'html', 'css', 'md'].includes(ext)) {
    return <FileCode className="h-5 w-5 text-blue-500" />;
  }
  if (['zip', 'tar', 'gz', 'rar'].includes(ext)) return <FileArchive className="h-5 w-5 text-amber-500" />;
  return <File className="h-5 w-5 text-[var(--text-muted)]" />;
}

export function SaveFileDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  initialFiles = null,
  onSuccess,
}: SaveFileDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(workspaceId ?? '');
  const [targetParentNodeId, setTargetParentNodeId] = useState<string | null>(parentNodeId ?? null);

  const handleAddFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files);
    setErrorMessage(null);

    // Validate size and videos
    for (const f of list) {
      if (f.type.startsWith('video/')) {
        setErrorMessage('Video files are not currently supported.');
        return;
      }
      if (f.size > MAX_FILE_SIZE) {
        setErrorMessage(`"${f.name}" exceeds the 50 MB limit (${formatBytes(f.size)}).`);
        return;
      }
    }

    setSelectedFiles((prev) => [...prev, ...list]);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setTargetWorkspaceId(workspaceId ?? '');
      setTargetParentNodeId(parentNodeId ?? null);

      if (initialFiles && initialFiles.length > 0) {
        setSelectedFiles(initialFiles);
      } else {
        setSelectedFiles([]);
      }
    }
  }, [isOpen, initialFiles, workspaceId, parentNodeId]);

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleAddFiles(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleAddFiles(e.target.files);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedFiles.length === 0) {
      setErrorMessage('Please select at least one file to upload.');
      return;
    }

    // Enqueue all files into the non-blocking upload manager
    uploadQueueStore.enqueueFiles(selectedFiles, {
      workspaceId: targetWorkspaceId || null,
      parentNodeId: targetParentNodeId || null,
    });

    onSuccess?.();
    onClose();
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <DialogHeader
          title="Upload Document or Files"
          subtitle="Save PDFs, documents, markdown, spreadsheets, or code files to your MindSpace."
          onClose={onClose}
        />

        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3.5 py-2.5 text-xs text-rose-500 animate-in fade-in">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Dropzone area */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-[var(--primary)] bg-[var(--primary)]/5 scale-[0.99]'
              : 'border-[var(--border)] hover:border-[var(--primary)]/50 hover:bg-[var(--surface-hover)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-muted)] group-hover:text-[var(--primary)] group-hover:scale-105 transition-all">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            Click to browse or drag and drop files here
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            PDFs, Word docs, Markdown, CSV, Code, Text, Archives (up to 50 MB each)
          </p>
        </div>

        {/* Selected Files List Preview */}
        {selectedFiles.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] px-1">
              <span>{selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} ready to save</span>
              <button
                type="button"
                onClick={() => setSelectedFiles([])}
                className="text-[11px] text-[var(--primary)] hover:underline cursor-pointer"
              >
                Clear all
              </button>
            </div>

            <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] p-1">
              {selectedFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between p-2 rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
                      {getFileIcon(file.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {file.name}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {formatBytes(file.size)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveFile(idx);
                    }}
                    title="Remove file"
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Target destination folder picker */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--text-secondary)]">Save Location</label>
          <SaveLocationPicker
            selectedWorkspaceId={targetWorkspaceId}
            selectedParentNodeId={targetParentNodeId}
            onChange={(wId: string, pId: string | null) => {
              setTargetWorkspaceId(wId);
              setTargetParentNodeId(pId);
            }}
          />
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            className="btn-editorial-ghost py-1.5 px-4"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={selectedFiles.length === 0}
            className="btn-editorial py-1.5 px-5"
          >
            <span>Upload {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}</span>
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
