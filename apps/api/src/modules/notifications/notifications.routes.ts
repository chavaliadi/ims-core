import { Router, type RequestHandler } from 'express';
import { idParamSchema, notificationsQuerySchema } from '@ims/shared';
import { validate } from '../../middleware/validate.js';
import type { NotificationsController } from './notifications.controller.js';

export function createNotificationsRouter(
  controller: NotificationsController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get('/', requireAuth, validate({ query: notificationsQuerySchema }), controller.list);
  router.post('/read-all', requireAuth, controller.markAllRead);
  router.post('/:id/read', requireAuth, validate({ params: idParamSchema }), controller.markRead);

  return router;
}
