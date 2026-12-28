import type { z } from 'zod';
import { ValidationError } from '../errors/index.js';

export function validateBody<T extends z.ZodTypeAny>(
  schema: T,
  body: unknown,
  message = 'Invalid request body',
  code = 'VALIDATION_ERROR',
): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ValidationError(message, result.error.format(), code);
  }
  return result.data;
}

export function validateQuery<T extends z.ZodTypeAny>(
  schema: T,
  query: unknown,
  message = 'Invalid query parameters',
  code = 'VALIDATION_ERROR',
): z.infer<T> {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw new ValidationError(message, result.error.format(), code);
  }
  return result.data;
}

export function validateParams<T extends z.ZodTypeAny>(
  schema: T,
  params: unknown,
  message = 'Invalid route parameters',
  code = 'VALIDATION_ERROR',
): z.infer<T> {
  const result = schema.safeParse(params);
  if (!result.success) {
    throw new ValidationError(message, result.error.format(), code);
  }
  return result.data;
}
