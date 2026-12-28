import { z } from 'zod';

export const AnnotationColorSchema = z.enum(['yellow', 'green', 'blue', 'coral']);
export type AnnotationColor = z.infer<typeof AnnotationColorSchema>;

export const CreateAnnotationSchema = z.object({
  id: z.string().uuid().optional(),
  resourceId: z.string().uuid().nullable().optional(),
  url: z.string().min(1, 'URL is required'),
  exactText: z.string().min(1, 'Exact text is required'),
  prefixText: z.string().nullable().optional(),
  suffixText: z.string().nullable().optional(),
  domSelector: z.string().nullable().optional(),
  color: AnnotationColorSchema.default('yellow'),
  note: z.string().max(5000).nullable().optional(),
});

export type CreateAnnotationInput = z.infer<typeof CreateAnnotationSchema>;

export const UpdateAnnotationSchema = z.object({
  color: AnnotationColorSchema.optional(),
  note: z.string().max(5000).nullable().optional(),
  resourceId: z.string().uuid().nullable().optional(),
});

export type UpdateAnnotationInput = z.infer<typeof UpdateAnnotationSchema>;

export const AnnotationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  resourceId: z.string().nullable().optional(),
  url: z.string(),
  exactText: z.string(),
  prefixText: z.string().nullable().optional(),
  suffixText: z.string().nullable().optional(),
  domSelector: z.string().nullable().optional(),
  color: AnnotationColorSchema,
  note: z.string().nullable().optional(),
  createdAt: z.union([z.string(), z.number(), z.date()]),
  updatedAt: z.union([z.string(), z.number(), z.date()]),
  deletedAt: z.union([z.string(), z.number(), z.date()]).nullable().optional(),
});

export type Annotation = z.infer<typeof AnnotationSchema>;
