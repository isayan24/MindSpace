import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { validateParams } from '../../core/validation/index.js';
import { BadRequestError } from '../../core/errors/index.js';
import { applySafeFileHeaders } from '../../core/http/safe-file-response.js';
import * as mediaService from './media.service.js';

const ObjectParamsSchema = z.object({
  objectId: z.string().min(1),
});

export async function uploadObject(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const parts = request.parts();
  let fileBuffer: Buffer | null = null;
  let filename = '';
  let mimetype = '';

  for await (const part of parts) {
    if (part.type === 'file') {
      filename = part.filename;
      mimetype = part.mimetype;
      fileBuffer = await part.toBuffer();
      break;
    }
  }

  if (!fileBuffer || fileBuffer.length === 0) {
    throw new BadRequestError('Media file is required.', 'FILE_REQUIRED');
  }

  const result = await mediaService.uploadMediaObject(
    userId,
    {
      filename: filename || 'image.png',
      mimetype: mimetype || 'image/png',
      buffer: fileBuffer,
      size: fileBuffer.length,
    },
    request.userAccess?.storageQuotaBytes,
  );

  return reply.status(201).send({ data: result });
}

export async function getObjectFile(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { objectId } = validateParams(ObjectParamsSchema, request.params);
  const fileData = await mediaService.getMediaObjectStream(userId, objectId);

  applySafeFileHeaders(reply, {
    mimeType: fileData.mimeType,
    filename: fileData.filename,
    contentLength: fileData.contentLength,
  });

  return reply.send(fileData.stream);
}
