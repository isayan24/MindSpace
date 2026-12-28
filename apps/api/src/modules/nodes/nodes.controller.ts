import type { FastifyRequest, FastifyReply } from 'fastify';
import {
  CreateNodeSchema,
  UpdateNodeSchema,
  MoveNodeSchema,
  ReorderNodeSchema,
  CreateNodeWithResourcesSchema,
} from '@mindspace/validation';
import { z } from 'zod';
import { validateBody, validateParams, validateQuery } from '../../core/validation/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import * as nodeService from './nodes.service.js';

const WorkspaceParamsSchema = z.object({
  workspaceId: z.string().min(1),
});

const NodeParamsSchema = z.object({
  nodeId: z.string().min(1),
  workspaceId: z.string().min(1).optional(),
});

const ListNodeQuerySchema = z.object({
  parentNodeId: z.string().optional(),
  all: z.string().optional(),
});

export async function listNodes(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const query = validateQuery(ListNodeQuerySchema, request.query);
  const isAll = query.all === 'true' || query.all === '1';

  const nodes = await nodeService.listNodes(userId, workspaceId, query.parentNodeId, isAll);
  return reply.status(200).send({ data: nodes });
}

export async function createNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const input = validateBody(CreateNodeSchema, request.body, 'Invalid container input', 'BAD_REQUEST');

  const node = await nodeService.createNode(userId, workspaceId, input);
  return reply.status(201).send({ data: node });
}

export async function getNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { nodeId, workspaceId } = validateParams(NodeParamsSchema, request.params);

  const node = await nodeService.getNodeWithAncestors(userId, nodeId);
  if (workspaceId && node.workspaceId !== workspaceId) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }
  return reply.status(200).send({ data: node });
}

export async function updateNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { nodeId } = validateParams(NodeParamsSchema, request.params);
  const input = validateBody(UpdateNodeSchema, request.body, 'Invalid container input', 'BAD_REQUEST');

  const updated = await nodeService.updateNode(userId, nodeId, input);
  return reply.status(200).send({ data: updated });
}

export async function deleteNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { nodeId } = validateParams(NodeParamsSchema, request.params);

  await nodeService.deleteNode(userId, nodeId);
  return reply.status(200).send({ data: { success: true } });
}

export async function moveNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { nodeId } = validateParams(NodeParamsSchema, request.params);
  const input = validateBody(MoveNodeSchema, request.body, 'Invalid move parameters', 'BAD_REQUEST');

  const moved = await nodeService.moveNode(userId, nodeId, input);
  return reply.status(200).send({ data: moved });
}

export async function reorderNode(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { nodeId } = validateParams(NodeParamsSchema, request.params);
  const input = validateBody(ReorderNodeSchema, request.body, 'Invalid reorder parameters', 'BAD_REQUEST');

  const node = await nodeService.reorderNode(userId, nodeId, input);
  return reply.status(200).send({ data: node });
}

export async function createNodeWithResources(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const input = validateBody(
    CreateNodeWithResourcesSchema,
    request.body,
    'Invalid container input',
    'BAD_REQUEST',
  );

  const node = await nodeService.createNodeWithResources(userId, workspaceId, input);
  return reply.status(201).send({ data: node });
}

