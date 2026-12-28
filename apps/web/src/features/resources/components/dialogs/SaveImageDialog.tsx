import { useState, useEffect, useRef, useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../../lib/api';
import {
  Image as ImageIcon,
  Loader2,
  AlertCircle,
  UploadCloud,
  X,
  FileImage,
  RefreshCw,
} from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { SaveLocationPicker } from '../SaveLocationPicker';

export interface SaveImageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  parentNodeId?: string | null;
  initialFile?: File | null;
  initialTitle?: string;
  initialDescription?: string;
  onSuccess?: (resource: ResourceItem) => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function cleanFilenameToTitle(filename: string): string {
  // Strip extension
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  // Replace underscores and dashes with spaces, trim
  return withoutExt.replace(/[_-]+/g, ' ').trim();
}

export function SaveImageDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  initialFile = null,
  initialTitle = '',
  initialDescription = '',
  onSuccess,
}: SaveImageDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(workspaceId ?? '');
  const [targetParentNodeId, setTargetParentNodeId] = useState<string | null>(
    parentNodeId ?? null,
  );

  // Helper to attach a new file and generate its preview
  const handleSetFile = useCallback((file: File) => {
    setSelectedFile(file);
    setErrorMessage(null);

    // Auto-suggest title if not manually customized yet
    const suggestedTitle = file.name ? cleanFilenameToTitle(file.name) : 'Pasted Image';
    setTitle((prev) => (prev ? prev : suggestedTitle));

    // Generate local object URL for preview
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);

    // Read dimensions
    const img = new Image();
    img.onload = () => {
      setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;
  }, []);

  // Cleanup object URL
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setDescription(initialDescription || '');
      setTargetWorkspaceId(workspaceId ?? '');
      setTargetParentNodeId(parentNodeId ?? null);

      if (initialFile) {
        handleSetFile(initialFile);
        if (initialTitle) {
          setTitle(initialTitle);
        }
      } else {
        setSelectedFile(null);
        setPreviewUrl(null);
        setDimensions(null);
        setTitle(initialTitle || '');
      }
    }
  }, [isOpen, initialFile, initialTitle, initialDescription, workspaceId, parentNodeId, handleSetFile]);

  // Paste listener inside modal when modal is open without a file
  useEffect(() => {
    if (!isOpen) return;

    function handleDialogPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleSetFile(file);
            break;
          }
        }
      }
    }

    window.addEventListener('paste', handleDialogPaste);
    return () => window.removeEventListener('paste', handleDialogPaste);
  }, [isOpen, handleSetFile]);

  // Drag and drop handlers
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

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        handleSetFile(file);
      } else {
        setErrorMessage('Please select a valid image file (PNG, JPG, WebP, GIF, SVG).');
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleSetFile(files[0]);
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setDimensions(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadMutation = useMutation({
    mutationFn: (formData: FormData) => api.resources.uploadImage(formData),
    onSuccess: (savedResource) => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      onSuccess?.(savedResource);
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to upload image');
    },
  });

  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.media?.saveImage);
  const isWebOffline = !isDesktop && typeof navigator !== 'undefined' && !navigator.onLine;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isWebOffline) {
      setErrorMessage('Cannot upload image while offline in browser. Please reconnect or use the Desktop App.');
      return;
    }

    if (!selectedFile) {
      setErrorMessage('Please select or paste an image to upload.');
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Please enter an image title.');
      return;
    }

    setErrorMessage(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('title', trimmedTitle);
    if (description.trim()) {
      formData.append('description', description.trim());
    }
    if (targetWorkspaceId) {
      formData.append('workspaceId', targetWorkspaceId);
      if (targetParentNodeId) {
        formData.append('parentNodeId', targetParentNodeId);
      }
    }

    uploadMutation.mutate(formData);
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="xl">
      <DialogHeader
        title="Upload Image"
        subtitle="Save an image to your MindSpace via paste, drag & drop, or file picker."
        onClose={onClose}
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <ImageIcon className="h-5 w-5" />
          </div>
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
        {isWebOffline && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400 animate-in fade-in">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Web browser cannot save images while offline. Connect to the internet or use the Desktop App.</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400 animate-in fade-in">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Hidden Native File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {/* 1. Image Dropzone or Preview Area */}
        {!selectedFile ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
              isDragging
                ? 'border-[var(--primary)] bg-[var(--primary-soft)] scale-[0.99]'
                : 'border-[var(--border)] hover:border-[var(--border-hover)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] group-hover:text-[var(--primary)] group-hover:scale-105 transition-all shadow-xs mb-3">
              <UploadCloud className="h-6 w-6" />
            </div>

            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Click to browse or drag and drop image here
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              PNG, JPG, WebP, GIF, SVG up to 25MB • Or press <kbd className="px-1 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)] text-[10px]">Ctrl+V</kbd> to paste
            </p>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black/5 dark:bg-black/40 flex items-center justify-center">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="max-h-full max-w-full object-contain"
                />
              )}

              {/* Action buttons on preview overlay */}
              <div className="absolute right-2 top-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Replace image"
                  className="flex h-7 items-center gap-1 rounded-lg bg-black/60 backdrop-blur-md px-2 text-[11px] font-semibold text-white hover:bg-black/80 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearFile}
                  title="Remove image"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/60 backdrop-blur-md text-white hover:bg-rose-600 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* File info pill */}
            <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-1.5 truncate max-w-[280px]">
                <FileImage className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <span className="truncate font-medium text-[var(--text-secondary)]">
                  {selectedFile.name || 'Pasted Image'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-medium">
                {dimensions && (
                  <span>
                    {dimensions.width} × {dimensions.height}
                  </span>
                )}
                {dimensions && <span>•</span>}
                <span>{formatBytes(selectedFile.size)}</span>
              </div>
            </div>
          </div>
        )}

        {/* 2. Title Input */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Title <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="e.g. System Architecture Diagram"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-hidden focus:ring-1 focus:ring-[var(--primary)] transition-all"
          />
        </div>

        {/* 3. Description Input */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Description / Notes <span className="text-[11px] font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <textarea
            rows={2}
            placeholder="Add context, tags, or notes about this image..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-hidden focus:ring-1 focus:ring-[var(--primary)] transition-all resize-y min-h-[60px]"
          />
        </div>

        {/* 4. Destination Picker */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Save Destination
          </label>
          <SaveLocationPicker
            selectedWorkspaceId={targetWorkspaceId}
            selectedParentNodeId={targetParentNodeId}
            onChange={(wsId, fldId) => {
              setTargetWorkspaceId(wsId);
              setTargetParentNodeId(fldId);
            }}
          />
        </div>

        {/* 5. Footer Actions */}
        <DialogFooter className="mt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={uploadMutation.isPending}
            className="btn-editorial-ghost py-2 px-4"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploadMutation.isPending || !selectedFile || isWebOffline}
            className="btn-editorial py-2 px-4"
          >
            {uploadMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Save Image</span>
              </>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
