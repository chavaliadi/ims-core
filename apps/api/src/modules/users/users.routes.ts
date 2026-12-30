import { Router, type RequestHandler } from 'express';
import {
  createUserBodySchema,
  idParamSchema,
  masterListQuerySchema,
  updateUserBodySchema,
} from '@ims/shared';
import { requireAnyRole } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import type { UsersController } from './users.controller.js';

export function createUsersRouter(
  controller: UsersController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = requireAnyRole('IMS_ADMIN');

  router.get('/', requireAuth, adminOnly, validate({ query: masterListQuerySchema }), controller.list);
  router.post('/', requireAuth, adminOnly, validate({ body: createUserBodySchema }), controller.create);
  router.patch(
    '/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateUserBodySchema }),
    controller.update,
  );

  return router;
}
