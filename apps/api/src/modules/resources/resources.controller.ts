import type { FastifyRequest, FastifyReply } from 'fastify';
import {
  SaveUrlSchema,
  SaveTextSchema,
  SaveImageSchema,
  SaveFileSchema,
  UpdateResourceSchema,
  MoveResourceSchema,
  ListResourcesQuerySchema,
  ReorderResourceSchema,
} from '@mindspace/validation';
import { z } from 'zod';
import { validateBody, validateParams, validateQuery } from '../../core/validation/index.js';
import { BadRequestError, ValidationError } from '../../core/errors/index.js';
import { applySafeFileHeaders } from '../../core/http/safe-file-response.js';
import * as resourceService from './services/resource.service.js';
import * as urlResourceService from './services/url-resource.service.js';
import * as textResourceService from './services/text-resource.service.js';
import * as imageResourceService from './services/image-resource.service.js';
import * as fileResourceService from './services/file-resource.service.js';

const ResourceParamsSchema = z.object({
  resourceId: z.string().min(1),
});

export async function listResources(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const filter = validateQuery(ListResourcesQuerySchema, request.query);
  const resources = await resourceService.listResources(userId, filter);
  return reply.status(200).send({ data: resources });
}

export async function getResource(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  const resource = await resourceService.getResourceById(userId, resourceId);
  return reply.status(200).send({ data: resource });
}

export async function saveUrl(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(SaveUrlSchema, request.body);
  const resource = await urlResourceService.saveUrlResource(userId, input);
  return reply.status(201).send({ data: resource });
}

export async function saveText(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const input = validateBody(SaveTextSchema, request.body);
  const resource = await textResourceService.saveTextResource(userId, input);
  return reply.status(201).send({ data: resource });
}

export async function updateResource(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  const input = validateBody(UpdateResourceSchema, request.body);
  const updated = await resourceService.updateResource(userId, resourceId, input);
  return reply.status(200).send({ data: updated });
}

export async function deleteResource(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  await resourceService.deleteResource(userId, resourceId);
  return reply.status(200).send({ data: { success: true } });
}

export async function moveResource(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  const input = validateBody(MoveResourceSchema, request.body);
  const moved = await resourceService.moveResource(userId, resourceId, input);
  return reply.status(200).send({ data: moved });
}

export async function saveImage(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const parts = request.parts();
  let fileBuffer: Buffer | null = null;
  let filename = '';
  let mimetype = '';
  const fields: Record<string, string> = {};

  for await (const part of parts) {
    if (part.type === 'file') {
      filename = part.filename;
      mimetype = part.mimetype;
      fileBuffer = await part.toBuffer();
    } else {
      fields[part.fieldname] = part.value as string;
    }
  }

  if (!fileBuffer || fileBuffer.length === 0) {
    throw new BadRequestError('Image file is required.', 'FILE_REQUIRED');
  }

  const parsed = SaveImageSchema.safeParse({
    title: fields.title || filename,
    description: fields.description || undefined,
    workspaceId:
      fields.workspaceId && fields.workspaceId !== 'null' && fields.workspaceId !== 'undefined'
        ? fields.workspaceId
        : null,
    parentNodeId:
      fields.parentNodeId && fields.parentNodeId !== 'null' && fields.parentNodeId !== 'undefined'
        ? fields.parentNodeId
        : null,
  });

  if (!parsed.success) {
    throw new ValidationError('Validation failed for image input.', parsed.error.flatten());
  }

  const resource = await imageResourceService.saveImageResource(
    userId,
    {
      filename: filename || 'image',
      mimetype: mimetype || 'image/png',
      buffer: fileBuffer,
      size: fileBuffer.length,
    },
    parsed.data,
    request.userAccess?.storageQuotaBytes,
  );

  return reply.status(201).send({ data: resource });
}

export async function saveFile(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const parts = request.parts();
  let fileBuffer: Buffer | null = null;
  let filename = '';
  let mimetype = '';
  const fields: Record<string, string> = {};

  for await (const part of parts) {
    if (part.type === 'file') {
      filename = part.filename;
      mimetype = part.mimetype;
      fileBuffer = await part.toBuffer();
    } else {
      fields[part.fieldname] = part.value as string;
    }
  }

  if (!fileBuffer || fileBuffer.length === 0) {
    throw new BadRequestError('File is required.', 'FILE_REQUIRED');
  }

  const parsed = SaveFileSchema.safeParse({
    title: fields.title || filename,
    description: fields.description || undefined,
    workspaceId:
      fields.workspaceId && fields.workspaceId !== 'null' && fields.workspaceId !== 'undefined'
        ? fields.workspaceId
        : null,
    parentNodeId:
      fields.parentNodeId && fields.parentNodeId !== 'null' && fields.parentNodeId !== 'undefined'
        ? fields.parentNodeId
        : null,
  });

  if (!parsed.success) {
    throw new ValidationError('Validation failed for file input.', parsed.error.flatten());
  }

  const resource = await fileResourceService.saveFileResource(
    userId,
    {
      filename: filename || 'file',
      mimetype: mimetype || 'application/octet-stream',
      buffer: fileBuffer,
      size: fileBuffer.length,
    },
    parsed.data,
    request.userAccess?.storageQuotaBytes,
  );

  return reply.status(201).send({ data: resource });
}

export async function getResourceFile(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  const fileData = await resourceService.getResourceFileStream(userId, resourceId);

  applySafeFileHeaders(reply, {
    mimeType: fileData.mimeType,
    filename: fileData.filename,
    contentLength: fileData.contentLength,
  });

  return reply.send(fileData.stream);
}

export async function reorderResource(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.id;
  const { resourceId } = validateParams(ResourceParamsSchema, request.params);
  const input = validateBody(ReorderResourceSchema, request.body);
  const resource = await resourceService.reorderResource(userId, resourceId, input);
  return reply.status(200).send({ data: resource });
}

