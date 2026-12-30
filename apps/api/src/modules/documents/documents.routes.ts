import { Router, type RequestHandler } from 'express';
import {
  createAmendmentBodySchema,
  createDeletionRequestBodySchema,
  createDocumentBodySchema,
  documentListQuerySchema,
  editRevisionBodySchema,
  editRevisionParamsSchema,
  fileDownloadQuerySchema,
  idParamSchema,
  submitDocumentBodySchema,
} from '@ims/shared';
import { validate } from '../../middleware/validate.js';
import type { DocumentsController } from './documents.controller.js';

export interface DocumentsRouterDeps {
  controller: DocumentsController;
  requireAuth: RequestHandler;
  uploadRateLimiter: RequestHandler;
  requiredUpload: RequestHandler;
  optionalUpload: RequestHandler;
}

export function createDocumentsRouter(deps: DocumentsRouterDeps): Router {
  const router = Router();

  router.get(
    '/',
    deps.requireAuth,
    validate({ query: documentListQuerySchema }),
    deps.controller.list,
  );

  router.post(
    '/',
    deps.requireAuth,
    deps.uploadRateLimiter,
    deps.requiredUpload,
    validate({ body: createDocumentBodySchema }),
    deps.controller.upload,
  );

  router.get(
    '/:id',
    deps.requireAuth,
    validate({ params: idParamSchema }),
    deps.controller.detail,
  );

  router.patch(
    '/:id/revisions/:revId',
    deps.requireAuth,
    deps.uploadRateLimiter,
    deps.optionalUpload,
    validate({ params: editRevisionParamsSchema, body: editRevisionBodySchema }),
    deps.controller.editRevision,
  );

  router.post(
    '/:id/submit',
    deps.requireAuth,
    validate({ params: idParamSchema, body: submitDocumentBodySchema }),
    deps.controller.submit,
  );

  router.post(
    '/:id/amendments',
    deps.requireAuth,
    deps.uploadRateLimiter,
    deps.requiredUpload,
    validate({ params: idParamSchema, body: createAmendmentBodySchema }),
    deps.controller.amend,
  );

  router.post(
    '/:id/deletion-requests',
    deps.requireAuth,
    validate({ params: idParamSchema, body: createDeletionRequestBodySchema }),
    deps.controller.requestDeletion,
  );

  router.get(
    '/:id/revisions/:revId/file',
    deps.requireAuth,
    validate({ params: editRevisionParamsSchema, query: fileDownloadQuerySchema }),
    deps.controller.downloadFile,
  );

  return router;
}
