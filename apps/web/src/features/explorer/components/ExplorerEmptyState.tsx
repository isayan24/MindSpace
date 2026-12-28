import { Folder, FolderPlus, Link2, FileText, Image as ImageIcon } from 'lucide-react';
import { useExplorerModals } from '../context/ExplorerModalContext';

export interface ExplorerEmptyStateProps {
  title?: string;
  description?: string;
}

export function ExplorerEmptyState({
  title = 'Nothing saved here yet',
  description = 'Organize your thoughts by creating folders, saving web links, uploading images, or writing notes.',
}: ExplorerEmptyStateProps) {
  const { openCreateFolder, openSaveUrl, openSaveText, openSaveImage } = useExplorerModals();

  return (
    <div className="bg-drafting-grid flex h-full flex-col items-center justify-center p-8 text-center">
      <div className="reg-plate relative z-10 max-w-lg w-full">
        <div className="plate-head">
          <span>SHEET · EMPTY</span>
          <span>0 ITEMS</span>
        </div>

        <div className="p-8 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center border border-[var(--border)] bg-[var(--surface-well)] text-[var(--text-muted)] mb-5">
            <Folder className="h-5 w-5" strokeWidth={1.4} />
          </div>

          <h3 className="font-serif text-3xl font-normal tracking-[-0.01em] text-[var(--text-primary)]">
            {title}
          </h3>
          <p className="mt-2 text-sm text-[var(--text-secondary)] max-w-sm leading-relaxed">
            {description}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => openCreateFolder()}
              className="btn-editorial-ghost"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[var(--container)]" />
              <span>Create Folder</span>
            </button>

            <button
              type="button"
              onClick={() => openSaveUrl()}
              className="btn-editorial-ghost"
            >
              <Link2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span>Save Link</span>
            </button>

            <button
              type="button"
              onClick={() => openSaveImage()}
              className="btn-editorial-ghost"
            >
              <ImageIcon className="h-3.5 w-3.5 text-[var(--image)]" />
              <span>Upload Image</span>
            </button>

            <button
              type="button"
              onClick={() => openSaveText()}
              className="btn-editorial"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Write Note</span>
            </button>
          </div>

          <div className="dim-rule w-full mt-7">
            <span>Tip · Press <kbd>Ctrl+V</kbd> anywhere to paste</span>
          </div>
        </div>
      </div>
    </div>
  );
}
