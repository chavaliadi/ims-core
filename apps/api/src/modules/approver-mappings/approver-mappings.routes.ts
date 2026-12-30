import { Router, type RequestHandler } from 'express';
import {
  approverMappingQuerySchema,
  createApproverMappingBodySchema,
  idParamSchema,
} from '@ims/shared';
import { requireAnyRole } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import type { ApproverMappingsController } from './approver-mappings.controller.js';

export function createApproverMappingsRouter(
  controller: ApproverMappingsController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = requireAnyRole('IMS_ADMIN');

  router.get(
    '/',
    requireAuth,
    adminOnly,
    validate({ query: approverMappingQuerySchema }),
    controller.list,
  );
  router.post(
    '/',
    requireAuth,
    adminOnly,
    validate({ body: createApproverMappingBodySchema }),
    controller.create,
  );
  router.delete(
    '/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema }),
    controller.deactivate,
  );

  return router;
}
