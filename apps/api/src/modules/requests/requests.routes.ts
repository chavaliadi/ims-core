import { Router, type RequestHandler } from 'express';
import {
  approveRequestBodySchema,
  idParamSchema,
  rejectRequestBodySchema,
  requestListQuerySchema,
} from '@ims/shared';
import { requireAnyRole } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import type { RequestsController } from './requests.controller.js';

export function createRequestsRouter(
  controller: RequestsController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const approverRoles = requireAnyRole('HOD', 'MR', 'IMS_ADMIN');

  router.get('/', requireAuth, validate({ query: requestListQuerySchema }), controller.list);
  router.get('/:id', requireAuth, validate({ params: idParamSchema }), controller.detail);
  router.post(
    '/:id/approve',
    requireAuth,
    approverRoles,
    validate({ params: idParamSchema, body: approveRequestBodySchema }),
    controller.approve,
  );
  router.post(
    '/:id/reject',
    requireAuth,
    approverRoles,
    validate({ params: idParamSchema, body: rejectRequestBodySchema }),
    controller.reject,
  );

  return router;
}
