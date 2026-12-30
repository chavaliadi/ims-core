import type { Request, RequestHandler } from 'express';
import type { CurrentUser } from '@ims/shared';
import type { AuthService } from '../modules/auth/auth.service.js';
import { AppError } from '../lib/errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    currentUser?: CurrentUser;
  }
}

export function createRequireAuthMiddleware(authService: AuthService): RequestHandler {
  return async (req, _res, next) => {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication is required.');
      }

      const user = await authService.getActiveUser(userId);
      if (!user) {
        await new Promise<void>((resolve) => {
          req.session.destroy(() => resolve());
        });
        throw new AppError(401, 'UNAUTHENTICATED', 'Your session is no longer valid.');
      }

      req.currentUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getAuthenticatedUser(req: Request): CurrentUser {
  if (!req.currentUser) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }
  return req.currentUser;
}
