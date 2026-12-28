import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@mindspace/db', '@mindspace/shared', '@mindspace/validation'],
  external: ['@prisma/client', '.prisma/client'],
});
