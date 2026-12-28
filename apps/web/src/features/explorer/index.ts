export {
  ExplorerModalProvider,
  useExplorerModals,
  type ExplorerModalProviderProps,
} from './context/ExplorerModalContext';

export { ExplorerToolbar, type ExplorerToolbarProps } from './components/ExplorerToolbar';
export { BreadcrumbDropLink, type BreadcrumbDropLinkProps } from './components/BreadcrumbDropLink';
export { ExplorerEmptyState, type ExplorerEmptyStateProps } from './components/ExplorerEmptyState';
export { ExplorerFolderSection, type ExplorerFolderSectionProps } from './components/ExplorerFolderSection';
export { ExplorerResourceSection, type ExplorerResourceSectionProps } from './components/ExplorerResourceSection';
export { ExplorerView, type ExplorerViewProps } from './components/ExplorerView';

export { ListTableHeader } from './components/ListTableHeader';
export { AddResourceMenu, type AddResourceMenuProps } from './components/inspector/AddResourceMenu';
export { ContainerDetailsPanel, type ContainerDetailsPanelProps } from './components/inspector/ContainerDetailsPanel';
export { ResourceDetailsPanel, type ResourceDetailsPanelProps } from './components/inspector/ResourceDetailsPanel';
export { ContainerIcon, ContainerIconBox } from './components/ContainerIcon';
export { FolderAppearancePicker } from './components/FolderAppearancePicker';
export { FolderAppearanceDialog, type CustomizeContainerTarget } from './components/FolderAppearanceDialog';
export { useContainerAppearance } from './hooks/useContainerAppearance';

export {
  useOptimisticDelete,
  getAllDescendantFolderIds,
  type OptimisticDeleteTarget,
  type UseOptimisticDeleteOptions,
} from './hooks/useOptimisticDelete';

export {
  useOptimisticMove,
  type OptimisticMoveTarget,
  type UseOptimisticMoveOptions,
} from './hooks/useOptimisticMove';

export {
  MINDSPACE_BATCH_MIME,
  isExternalFileDrag,
  isInternalBatchDrag,
  encodeBatchDragData,
  decodeBatchDragData,
  setBatchDragGhost,
  type BatchDragPayload,
} from './utils/dragUtils';

export { BatchActionDock, type BatchActionDockProps } from './components/batch/BatchActionDock';
export { BatchMoveDialog, type BatchMoveDialogProps } from './components/batch/BatchMoveDialog';
export { BatchDeleteDialog, type BatchDeleteDialogProps } from './components/batch/BatchDeleteDialog';
export {
  useExplorerSelection,
  explorerSelectionStore,
  type OrderedSelectionItem,
} from './stores/useExplorerSelectionStore';

