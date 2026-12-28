import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repository, type AnnotationItem } from '../../../lib/repository';

export const ANNOTATION_QUERY_KEYS = {
  all: ['annotations'] as const,
  byUrl: (url: string) => ['annotations', 'by-url', url] as const,
  byResource: (resourceId: string) => ['annotations', 'by-resource', resourceId] as const,
};

/**
 * Hook to retrieve all annotations associated with a specific URL
 */
export function useAnnotationsByUrl(url: string | null | undefined) {
  return useQuery<AnnotationItem[]>({
    queryKey: ANNOTATION_QUERY_KEYS.byUrl(url ?? ''),
    queryFn: () => (url ? repository.annotations.listByUrl(url) : Promise.resolve([])),
    enabled: Boolean(url),
    staleTime: 1000 * 30, // 30 seconds
  });
}

/**
 * Hook to retrieve all annotations linked to a saved Resource entity
 */
export function useAnnotationsByResource(resourceId: string | null | undefined) {
  return useQuery<AnnotationItem[]>({
    queryKey: ANNOTATION_QUERY_KEYS.byResource(resourceId ?? ''),
    queryFn: () => (resourceId ? repository.annotations.listByResource(resourceId) : Promise.resolve([])),
    enabled: Boolean(resourceId),
    staleTime: 1000 * 30,
  });
}

/**
 * Hook to create a new text annotation
 */
export function useCreateAnnotation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof repository.annotations.create>[0]) =>
      repository.annotations.create(data),
    onSuccess: (newAnnotation) => {
      queryClient.invalidateQueries({ queryKey: ANNOTATION_QUERY_KEYS.all });
      if (newAnnotation.url) {
        queryClient.invalidateQueries({ queryKey: ANNOTATION_QUERY_KEYS.byUrl(newAnnotation.url) });
      }
      if (newAnnotation.resourceId) {
        queryClient.invalidateQueries({
          queryKey: ANNOTATION_QUERY_KEYS.byResource(newAnnotation.resourceId),
        });
      }
    },
  });
}

/**
 * Hook to update an existing annotation (color, note, or linked resource)
 */
export function useUpdateAnnotation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof repository.annotations.update>[1];
    }) => repository.annotations.update(id, data),
    onSuccess: (updatedAnnotation) => {
      queryClient.invalidateQueries({ queryKey: ANNOTATION_QUERY_KEYS.all });
      if (updatedAnnotation.url) {
        queryClient.invalidateQueries({
          queryKey: ANNOTATION_QUERY_KEYS.byUrl(updatedAnnotation.url),
        });
      }
      if (updatedAnnotation.resourceId) {
        queryClient.invalidateQueries({
          queryKey: ANNOTATION_QUERY_KEYS.byResource(updatedAnnotation.resourceId),
        });
      }
    },
  });
}

/**
 * Hook to delete an annotation
 */
export function useDeleteAnnotation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => repository.annotations.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ANNOTATION_QUERY_KEYS.all });
    },
  });
}
