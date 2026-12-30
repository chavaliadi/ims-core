import type { RequestHandler } from 'express';
import type {
  CreateAmendmentBody,
  CreateDeletionRequestBody,
  CreateDocumentBody,
  DocumentListQuery,
  EditRevisionBody,
  EditRevisionParams,
  FileDisposition,
  SubmitDocumentBody,
} from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedBody, getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import { parseIdempotencyKey } from '../../lib/idempotency.js';
import { AppError } from '../../lib/errors.js';
import type { DocumentsService } from './documents.service.js';

function toContentDisposition(disposition: FileDisposition, filename: string): string {
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replaceAll('"', '').replaceAll('\\', '');
  const encoded = encodeURIComponent(filename);
  return `${disposition}; filename="${asciiFallback || 'document'}"; filename*=UTF-8''${encoded}`;
}

export class DocumentsController {
  constructor(private readonly service: DocumentsService) {}

  list: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const query = getValidatedQuery<DocumentListQuery>(req);
      res.status(200).json(await this.service.list(user, query));
    } catch (error) {
      next(error);
    }
  };

  upload: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const body = getValidatedBody<CreateDocumentBody>(req);
      if (!req.validatedFile) {
        throw new AppError(400, 'INVALID_FILE', 'A PDF, DOCX, or XLSX file is required.');
      }
      const idempotencyKey = parseIdempotencyKey(req.headers['idempotency-key']);
      const result = await this.service.uploadNew(user, body, req.validatedFile, idempotencyKey, {
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };

  detail: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      res.status(200).json(await this.service.getDetail(user, params.id));
    } catch (error) {
      next(error);
    }
  };

  editRevision: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<EditRevisionParams>(req);
      const body = getValidatedBody<EditRevisionBody>(req);
      const result = await this.service.editRevision(
        user,
        params.id,
        params.revId,
        body,
        req.validatedFile,
        { ip: req.ip, requestId: req.requestId },
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  submit: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<SubmitDocumentBody>(req);
      const idempotencyKey = parseIdempotencyKey(req.headers['idempotency-key']);
      const result = await this.service.submit(user, params.id, body, idempotencyKey, {
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };

  amend: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<CreateAmendmentBody>(req);
      if (!req.validatedFile) {
        throw new AppError(400, 'INVALID_FILE', 'A PDF, DOCX, or XLSX file is required.');
      }
      const idempotencyKey = parseIdempotencyKey(req.headers['idempotency-key']);
      const result = await this.service.createAmendment(
        user,
        params.id,
        body,
        req.validatedFile,
        idempotencyKey,
        { ip: req.ip, requestId: req.requestId },
      );
      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };

  requestDeletion: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<CreateDeletionRequestBody>(req);
      const idempotencyKey = parseIdempotencyKey(req.headers['idempotency-key']);
      const result = await this.service.createDeletionRequest(
        user,
        params.id,
        body.reason,
        idempotencyKey,
        { ip: req.ip, requestId: req.requestId },
      );
      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  };

  downloadFile: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<EditRevisionParams>(req);
      const query = getValidatedQuery<{ disposition?: FileDisposition }>(req);
      const result = await this.service.downloadFile(
        user,
        params.id,
        params.revId,
        query.disposition,
        { ip: req.ip, requestId: req.requestId },
      );

      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', String(result.sizeBytes));
      res.setHeader(
        'Content-Disposition',
        toContentDisposition(result.disposition, result.originalName),
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');

      result.stream.on('error', (streamErr) => {
        next(streamErr);
      });
      result.stream.pipe(res);
    } catch (error) {
      next(error);
    }
  };
}
