import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FolderColorId, FolderIconId } from '@mindspace/shared';
import { api, type NodeDetailItem, type NodeItem, type WorkspaceItem } from '../../../lib/api';
import { toastStore } from '../../../components/ui/toast/toastStore';

export interface UpdateContainerAppearanceInput {
  kind: 'workspace' | 'node';
  id: string;
  workspaceId?: string;
  icon?: FolderIconId | null;
  color?: FolderColorId | null;
}

export function useContainerAppearance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ kind, id, icon, color }: UpdateContainerAppearanceInput) => {
      const payload: { icon?: FolderIconId | null; color?: FolderColorId | null } = {};
      if (icon !== undefined) payload.icon = icon;
      if (color !== undefined) payload.color = color;

      if (kind === 'workspace') {
        return api.workspaces.update(id, payload);
      }
      return api.nodes.update(id, payload);
    },
    onMutate: async (variables) => {
      const patch = {
        ...(variables.icon !== undefined ? { icon: variables.icon } : {}),
        ...(variables.color !== undefined ? { color: variables.color } : {}),
      };

      if (variables.kind === 'workspace') {
        await queryClient.cancelQueries({ queryKey: ['workspaces'] });
        await queryClient.cancelQueries({ queryKey: ['workspace', variables.id] });

        const prevWorkspaces = queryClient.getQueriesData<WorkspaceItem[]>({
          queryKey: ['workspaces'],
        });
        const prevWorkspace = queryClient.getQueryData<WorkspaceItem>([
          'workspace',
          variables.id,
        ]);

        queryClient.setQueriesData<WorkspaceItem[]>({ queryKey: ['workspaces'] }, (old) =>
          old?.map((ws) => (ws.id === variables.id ? { ...ws, ...patch } : ws)),
        );
        queryClient.setQueryData<WorkspaceItem>(['workspace', variables.id], (old) =>
          old ? { ...old, ...patch } : old,
        );

        return { prevWorkspaces, prevWorkspace };
      }

      await queryClient.cancelQueries({ queryKey: ['nodes'] });
      await queryClient.cancelQueries({ queryKey: ['node'] });

      const prevNodes = queryClient.getQueriesData<NodeItem[]>({ queryKey: ['nodes'] });
      const prevNodeDetails = queryClient.getQueriesData<NodeDetailItem>({ queryKey: ['node'] });

      queryClient.setQueriesData<NodeItem[]>({ queryKey: ['nodes'] }, (old) =>
        Array.isArray(old)
          ? old.map((n) => (n.id === variables.id ? { ...n, ...patch } : n))
          : old,
      );
      queryClient.setQueriesData<NodeDetailItem>({ queryKey: ['node'] }, (old) => {
        if (!old) return old;
        const nextChildren = Array.isArray(old.children)
          ? old.children.map((c) => (c.id === variables.id ? { ...c, ...patch } : c))
          : old.children;
        return old.id === variables.id
          ? { ...old, ...patch, children: nextChildren }
          : { ...old, children: nextChildren };
      });

      return { prevNodes, prevNodeDetails };
    },
    onError: (err: Error, variables, context) => {
      if (context) {
        if (variables.kind === 'workspace') {
          context.prevWorkspaces?.forEach(([key, data]) => queryClient.setQueryData(key, data));
          if (context.prevWorkspace !== undefined) {
            queryClient.setQueryData(['workspace', variables.id], context.prevWorkspace);
          }
        } else {
          context.prevNodes?.forEach(([key, data]) => queryClient.setQueryData(key, data));
          context.prevNodeDetails?.forEach(([key, data]) => queryClient.setQueryData(key, data));
        }
      }
      toastStore.addToast({
        type: 'error',
        title: err.message || 'Failed to update folder appearance',
      });
    },
    onSettled: (_data, _err, variables) => {
      if (variables.kind === 'workspace') {
        queryClient.invalidateQueries({ queryKey: ['workspaces'] });
        queryClient.invalidateQueries({ queryKey: ['workspace', variables.id] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['nodes'] });
        queryClient.invalidateQueries({ queryKey: ['node', variables.id] });
        if (variables.workspaceId) {
          queryClient.invalidateQueries({ queryKey: ['nodes', variables.workspaceId] });
        }
      }
    },
  });
}
