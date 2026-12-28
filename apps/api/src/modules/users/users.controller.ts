import type { FastifyRequest, FastifyReply } from 'fastify';
import { UpdateUserPreferencesSchema } from '@mindspace/validation';
import { z } from 'zod';
import { validateBody, validateParams } from '../../core/validation/index.js';
import * as usersService from './users.service.js';

const SessionParamsSchema = z.object({
  sessionId: z.string().min(1),
});

export async function getProfile(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const currentSessionId = request.session!.id;
  const profile = await usersService.getProfile(userId, currentSessionId);
  return reply.status(200).send({ data: profile });
}

export async function revokeSession(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const currentSessionId = request.session!.id;
  const { sessionId } = validateParams(SessionParamsSchema, request.params);
  const result = await usersService.revokeSession(userId, sessionId, currentSessionId);
  return reply.status(200).send({ data: result });
}

export async function revokeOtherSessions(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const currentSessionId = request.session!.id;
  const result = await usersService.revokeOtherSessions(userId, currentSessionId);
  return reply.status(200).send({ data: result });
}

export async function getPreferences(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const preferences = await usersService.getPreferences(userId);
  return reply.status(200).send({ data: preferences });
}

export async function updatePreferences(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(
    UpdateUserPreferencesSchema,
    request.body,
    'Invalid preferences input',
    'BAD_REQUEST',
  );
  const preferences = await usersService.updatePreferences(userId, input);
  return reply.status(200).send({ data: preferences });
}
