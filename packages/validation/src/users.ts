import { z } from 'zod';

export const ThemeModeSchema = z.enum(['dark', 'light', 'auto']);
export const PaletteTypeSchema = z.enum(['solid', 'gradient']);
export const AtmosphereTintSchema = z.enum(['off', 'subtle', 'rich']);

const HexColorSchema = z
  .string()
  .regex(/^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/, 'Invalid hex color');

export const CustomGradientSchema = z.object({
  fromHex: HexColorSchema,
  toHex: HexColorSchema,
  angle: z.number().int().min(0).max(360).default(135),
});

export const UserPreferencesSchema = z.object({
  designSystem: z.string().trim().min(1).max(64).default('editorial'),
  mode: ThemeModeSchema.default('dark'),
  paletteType: PaletteTypeSchema.default('solid'),
  accentId: z.string().trim().min(1).max(64).default('editorial-terracotta'),
  customHex: HexColorSchema.optional().nullable(),
  gradientId: z.string().trim().min(1).max(64).default('arc-neon'),
  customGradient: CustomGradientSchema.optional().nullable(),
  tint: AtmosphereTintSchema.default('off'),
  grain: z.boolean().default(false),
});

export const UpdateUserPreferencesSchema = UserPreferencesSchema.partial();

export type UserPreferencesInput = z.infer<typeof UserPreferencesSchema>;
export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;
