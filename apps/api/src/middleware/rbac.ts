import type { RequestHandler } from 'express';
import type { Role } from '@ims/shared';
import { AppError } from '../lib/errors.js';
import { getAuthenticatedUser } from './auth.js';

export function requireAnyRole(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    const user = getAuthenticatedUser(req);
    const hasRole = allowedRoles.some((role) => user.roles.includes(role));
    if (!hasRole) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
      return;
    }
    next();
  };
}
