export interface WorkspaceTab {
  id: string;
  workspaceId: string;
  url: string;
  title: string;
  favicon?: string;
  lastAccessed: number;
  resourceId?: string;
  isHibernated?: boolean;
  createdAt: number;
}
