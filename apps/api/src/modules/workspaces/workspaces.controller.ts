import type { FastifyRequest, FastifyReply } from 'fastify';
import { CreateWorkspaceSchema, SaveScratchpadSchema, UpdateWorkspaceSchema } from '@mindspace/validation';
import { z } from 'zod';
import { validateBody, validateParams } from '../../core/validation/index.js';
import * as workspaceService from './workspaces.service.js';

const WorkspaceParamsSchema = z.object({
  workspaceId: z.string().min(1),
});

export async function listWorkspaces(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const workspaces = await workspaceService.listWorkspaces(userId);
  return reply.status(200).send({ data: workspaces });
}

export async function getWorkspace(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const workspace = await workspaceService.getWorkspaceById(userId, workspaceId);
  return reply.status(200).send({ data: workspace });
}

export async function createWorkspace(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(
    CreateWorkspaceSchema,
    request.body,
    'Invalid workspace input',
    'BAD_REQUEST',
  );
  const workspace = await workspaceService.createWorkspace(
    userId,
    input,
    request.userAccess?.workspaceLimit,
  );
  return reply.status(201).send({ data: workspace });
}

export async function updateWorkspace(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const input = validateBody(
    UpdateWorkspaceSchema,
    request.body,
    'Invalid workspace input',
    'BAD_REQUEST',
  );
  const workspace = await workspaceService.updateWorkspace(userId, workspaceId, input);
  return reply.status(200).send({ data: workspace });
}

export async function deleteWorkspace(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  await workspaceService.deleteWorkspace(userId, workspaceId);
  return reply.status(200).send({ data: { success: true } });
}

export async function getScratchpad(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const scratchpad = await workspaceService.getScratchpad(userId, workspaceId);
  return reply.status(200).send({ data: scratchpad });
}

export async function saveScratchpad(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { workspaceId } = validateParams(WorkspaceParamsSchema, request.params);
  const body = validateBody(SaveScratchpadSchema, request.body ?? {});
  const scratchpad = await workspaceService.saveScratchpad(userId, workspaceId, body);
  return reply.status(200).send({ data: scratchpad });
}
