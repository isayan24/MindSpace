export type AnnotationTool = 'select' | 'pen' | 'highlighter' | 'arrow' | 'rectangle' | 'text';

export interface Point {
  x: number;
  y: number;
}

export interface BaseAnnotationElement {
  id: string;
  type: AnnotationTool;
  color: string;
  strokeWidth: number;
}

export interface PenElement extends BaseAnnotationElement {
  type: 'pen';
  points: Point[];
}

export interface HighlighterElement extends BaseAnnotationElement {
  type: 'highlighter';
  points: Point[];
  opacity: number;
}

export interface ArrowElement extends BaseAnnotationElement {
  type: 'arrow';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface RectangleElement extends BaseAnnotationElement {
  type: 'rectangle';
  startX?: number;
  startY?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextElement extends BaseAnnotationElement {
  type: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
}

export type AnnotationElement =
  | PenElement
  | HighlighterElement
  | ArrowElement
  | RectangleElement
  | TextElement;

export interface ImageAnnotationData {
  version: 1;
  updatedAt: string;
  elements: AnnotationElement[];
}

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';
