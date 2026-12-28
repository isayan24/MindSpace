import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type ResourceItem } from '../../../../lib/api';

export interface ImageGalleryNavProps {
  images: ResourceItem[];
  currentIndex: number;
  onNavigate: (index: number) => void;
}

export function ImageGalleryNav({ images, currentIndex, onNavigate }: ImageGalleryNavProps) {
  if (images.length <= 1 || currentIndex < 0) return null;

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < images.length - 1;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasPrev) onNavigate(currentIndex - 1);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasNext) onNavigate(currentIndex + 1);
  };

  return (
    <>
      {/* Left Previous Button */}
      {hasPrev && (
        <div data-interactive="true" className="absolute left-4 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={handlePrev}
            title="Previous image (← Arrow Left)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/90 shadow-xl backdrop-blur-md hover:bg-black/85 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Right Next Button */}
      {hasNext && (
        <div data-interactive="true" className="absolute right-4 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={handleNext}
            title="Next image (→ Arrow Right)"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/90 shadow-xl backdrop-blur-md hover:bg-black/85 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Counter Badge */}
      <div
        data-interactive="true"
        className="absolute top-4 right-4 z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs font-mono font-medium text-white/90 shadow-lg backdrop-blur-md"
      >
        <span>{currentIndex + 1}</span>
        <span className="text-white/40">/</span>
        <span>{images.length}</span>
      </div>
    </>
  );
}
