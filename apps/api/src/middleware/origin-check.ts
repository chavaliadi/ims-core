import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createOriginCheckMiddleware(allowedOrigin: string): RequestHandler {
  const normalizedAllowed = new URL(allowedOrigin).origin;

  return (req, _res, next) => {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      next();
      return;
    }

    const originHeader = req.header('origin');
    if (originHeader !== undefined) {
      if (originHeader === 'null') {
        next(new AppError(403, 'FORBIDDEN', 'Cross-origin request rejected.'));
        return;
      }
      try {
        const parsed = new URL(originHeader).origin;
        if (parsed !== normalizedAllowed) {
          next(new AppError(403, 'FORBIDDEN', 'Cross-origin request rejected.'));
          return;
        }
      } catch {
        next(new AppError(403, 'FORBIDDEN', 'Invalid Origin header.'));
        return;
      }
      next();
      return;
    }

    const refererHeader = req.header('referer');
    if (refererHeader !== undefined) {
      try {
        const parsed = new URL(refererHeader).origin;
        if (parsed !== normalizedAllowed) {
          next(new AppError(403, 'FORBIDDEN', 'Cross-origin request rejected.'));
          return;
        }
      } catch {
        next(new AppError(403, 'FORBIDDEN', 'Invalid Referer header.'));
        return;
      }
    }

    next();
  };
}
