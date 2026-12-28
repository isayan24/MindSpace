import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../auth/index.js';
import * as controller from './workspaces.controller.js';

const SCRATCHPAD_BODY_LIMIT = 10 * 1024 * 1024; // 10 MiB safety net for large vector canvases

export const workspaceRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.get('/', controller.listWorkspaces);
  fastify.post('/', controller.createWorkspace);
  fastify.get('/:workspaceId', controller.getWorkspace);
  fastify.patch('/:workspaceId', controller.updateWorkspace);
  fastify.delete('/:workspaceId', controller.deleteWorkspace);
  fastify.get('/:workspaceId/scratchpad', controller.getScratchpad);
  fastify.put('/:workspaceId/scratchpad', { bodyLimit: SCRATCHPAD_BODY_LIMIT }, controller.saveScratchpad);
};
