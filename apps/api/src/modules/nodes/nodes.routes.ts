import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../auth/index.js';
import * as controller from './nodes.controller.js';

export const nodeRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.get('/workspaces/:workspaceId/nodes', controller.listNodes);
  fastify.post('/workspaces/:workspaceId/nodes', controller.createNode);
  fastify.post('/workspaces/:workspaceId/nodes/create-with-resources', controller.createNodeWithResources);
  fastify.get('/nodes/:nodeId', controller.getNode);
  fastify.get('/workspaces/:workspaceId/nodes/:nodeId', controller.getNode);
  fastify.patch('/nodes/:nodeId', controller.updateNode);
  fastify.delete('/nodes/:nodeId', controller.deleteNode);
  fastify.post('/nodes/:nodeId/move', controller.moveNode);
  fastify.patch('/nodes/:nodeId/reorder', controller.reorderNode);
};
