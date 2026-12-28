import type { AnnotationElement, PenElement, HighlighterElement, ArrowElement, RectangleElement, TextElement } from './annotation-types';
import { resolveImageCrossOrigin } from '../../../../lib/media-fetch';

export interface RenderAnnotatedImageOptions {
  imageUrl: string;
  elements: AnnotationElement[];
  naturalWidth: number;
  naturalHeight: number;
}

/**
 * High-resolution offscreen canvas renderer.
 * Bakes vector annotations directly onto an image at native 1:1 resolution.
 */
export async function renderAnnotatedImageBlob({
  imageUrl,
  elements,
  naturalWidth,
  naturalHeight,
}: RenderAnnotatedImageOptions): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = resolveImageCrossOrigin(imageUrl);

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image for annotation export'));
    img.src = imageUrl;
  });

  const width = naturalWidth || img.naturalWidth || img.width;
  const height = naturalHeight || img.naturalHeight || img.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context not available');
  }

  // 1. Draw base image at 1:1 natural pixel dimensions
  ctx.drawImage(img, 0, 0, width, height);

  // If no annotations, return original image canvas blob immediately
  if (elements.length === 0) {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas toBlob failed'))), 'image/png');
    });
  }

  // 2. Render each annotation element
  for (const el of elements) {
    ctx.save();

    if (el.type === 'pen') {
      drawPen(ctx, el);
    } else if (el.type === 'highlighter') {
      drawHighlighter(ctx, el);
    } else if (el.type === 'arrow') {
      drawArrow(ctx, el);
    } else if (el.type === 'rectangle') {
      drawRectangle(ctx, el);
    } else if (el.type === 'text') {
      drawText(ctx, el);
    }

    ctx.restore();
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas toBlob failed'))), 'image/png');
  });
}

function drawPen(ctx: CanvasRenderingContext2D, el: PenElement) {
  if (el.points.length < 2) return;
  ctx.strokeStyle = el.color;
  ctx.lineWidth = el.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(el.points[0].x, el.points[0].y);

  for (let i = 1; i < el.points.length - 1; i++) {
    const xc = (el.points[i].x + el.points[i + 1].x) / 2;
    const yc = (el.points[i].y + el.points[i + 1].y) / 2;
    ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, xc, yc);
  }

  const last = el.points[el.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawHighlighter(ctx: CanvasRenderingContext2D, el: HighlighterElement) {
  if (el.points.length < 2) return;
  ctx.globalAlpha = el.opacity || 0.45;
  ctx.strokeStyle = el.color;
  ctx.lineWidth = el.strokeWidth;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(el.points[0].x, el.points[0].y);

  for (let i = 1; i < el.points.length; i++) {
    ctx.lineTo(el.points[i].x, el.points[i].y);
  }

  ctx.stroke();
}

function drawArrow(ctx: CanvasRenderingContext2D, el: ArrowElement) {
  const { startX, startY, endX, endY, color, strokeWidth } = el;
  const headLength = Math.max(16, strokeWidth * 3.5);
  const angle = Math.atan2(endY - startY, endX - startX);

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Shaft
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Triangular Arrowhead
  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(
    endX - headLength * Math.cos(angle - Math.PI / 6),
    endY - headLength * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    endX - headLength * Math.cos(angle + Math.PI / 6),
    endY - headLength * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

function drawRectangle(ctx: CanvasRenderingContext2D, el: RectangleElement) {
  const { x, y, width, height, color, strokeWidth } = el;
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineJoin = 'round';

  const radius = Math.min(8, width / 4, height / 4);
  if (radius > 2 && typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.stroke();
  } else {
    ctx.strokeRect(x, y, width, height);
  }
}

function drawText(ctx: CanvasRenderingContext2D, el: TextElement) {
  const { x, y, text, color, fontSize } = el;
  ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'top';

  // Subtle contrast drop shadow for legibility over any background
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;

  // High-contrast stroke outline
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1.5, fontSize * 0.08);
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeText(text, x, y);

  // Text fill
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * Triggers native browser file download for a rendered blob
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
