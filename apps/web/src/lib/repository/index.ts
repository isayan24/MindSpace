import { httpRepository } from './http-repository';
import { desktopRepository } from './desktop-repository';
import type { DataRepository } from './types';

export * from './types';
export * from './hydration';
export { httpRepository } from './http-repository';
export { desktopRepository } from './desktop-repository';

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.db);
}

/**
 * Singleton repository proxy that dynamically routes queries and mutations to:
 * - Desktop Local SQLite (`desktopRepository`) when running inside Electron
 * - Remote Fastify Server (`httpRepository`) when running in a standard web browser
 */
export const repository: DataRepository = new Proxy({} as DataRepository, {
  get(_target, prop: keyof DataRepository) {
    const activeRepo = isDesktopApp() ? desktopRepository : httpRepository;
    return activeRepo[prop];
  },
});
