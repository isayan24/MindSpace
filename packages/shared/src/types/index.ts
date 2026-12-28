export const ResourceType = {
  URL: 'URL',
  TEXT: 'TEXT',
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  FILE: 'FILE',
  CANVAS: 'CANVAS',
} as const;

export type ResourceTypeValue = (typeof ResourceType)[keyof typeof ResourceType];

export const NodeType = {
  MANUAL: 'MANUAL',
  SOURCE_GROUP: 'SOURCE_GROUP',
} as const;

export type NodeTypeValue = (typeof NodeType)[keyof typeof NodeType];

export const FOLDER_ICON_IDS = [
  'folder',
  'sparkles',
  'code',
  'book',
  'briefcase',
  'flame',
  'globe',
  'layers',
  'terminal',
  'camera',
  'music',
  'heart',
  'star',
  'zap',
  'palette',
  'compass',
] as const;

export type FolderIconId = (typeof FOLDER_ICON_IDS)[number];

export const FOLDER_COLOR_IDS = [
  'default',
  'cinnabar',
  'cobalt',
  'emerald',
  'amber',
  'violet',
  'pink',
  'slate',
] as const;

export type FolderColorId = (typeof FOLDER_COLOR_IDS)[number];

export interface BreadcrumbItem {
  id: string;
  name: string;
  type: 'WORKSPACE' | 'NODE';
}

export interface ApiSuccessResponse<T> {
  data: T;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  error: ApiErrorPayload;
}
