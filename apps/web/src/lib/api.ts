/**
 * Unified API Client for MindSpace
 *
 * Automatically routes queries and mutations:
 * - When running in Electron: uses Desktop Local SQLite (0ms instant navigation + transactional outbox)
 * - When running in Browser: uses remote Fastify server via Ky
 */
export * from './repository';
export { repository as api } from './repository';
export { API_BASE, apiClient } from './repository/http-repository';
export { resolveMediaUrl, getFileExtension, getResourceDomainOrBadge } from './media';
