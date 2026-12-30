import { Router, type RequestHandler } from 'express';
import { authLoginQuerySchema, devLoginBodySchema } from '@ims/shared';
import { validate } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';

export function createAuthRouter(
  controller: AuthController,
  requireAuth: RequestHandler,
  authRateLimiter: RequestHandler,
  devLoginEnabled: boolean,
): Router {
  const router = Router();

  router.get('/login', authRateLimiter, validate({ query: authLoginQuerySchema }), controller.login);
  router.get('/callback', authRateLimiter, controller.callback);
  router.get('/me', requireAuth, controller.me);
  router.post('/logout', requireAuth, controller.logout);

  if (devLoginEnabled) {
    router.post(
      '/dev-login',
      authRateLimiter,
      validate({ body: devLoginBodySchema }),
      controller.devLogin,
    );
  }

  return router;
}
