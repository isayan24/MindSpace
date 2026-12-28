import type { FastifyRequest, FastifyReply } from 'fastify';
import { BatchMoveSchema, BatchDeleteSchema } from '@mindspace/validation';
import { validateBody } from '../../core/validation/index.js';
import * as batchService from './batch.service.js';

export async function batchMove(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(BatchMoveSchema, request.body, 'Invalid batch move input', 'BAD_REQUEST');

  const result = await batchService.batchMove(userId, input);
  return reply.status(200).send({ data: result });
}

export async function batchDelete(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(BatchDeleteSchema, request.body, 'Invalid batch delete input', 'BAD_REQUEST');

  const result = await batchService.batchDelete(userId, input);
  return reply.status(200).send({ data: result });
}
