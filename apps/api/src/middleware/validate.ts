import type { Request, RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../lib/errors.js';

export interface ValidationSchemas<TBody = unknown, TQuery = unknown, TParams = unknown> {
  body?: ZodType<TBody>;
  query?: ZodType<TQuery>;
  params?: ZodType<TParams>;
}

declare module 'express-serve-static-core' {
  interface Request {
    validatedBody?: unknown;
    validatedQuery?: unknown;
    validatedParams?: unknown;
  }
}

export function validate<TBody = unknown, TQuery = unknown, TParams = unknown>(
  schemas: ValidationSchemas<TBody, TQuery, TParams>,
): RequestHandler {
  return (req, _res, next) => {
    const details: Array<{ field: string; message: string; location: string }> = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'params',
            field: issue.path.join('.') || 'params',
            message: issue.message,
          });
        }
      } else {
        req.validatedParams = parsed.data;
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'query',
            field: issue.path.join('.') || 'query',
            message: issue.message,
          });
        }
      } else {
        req.validatedQuery = parsed.data;
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body ?? {});
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'body',
            field: issue.path.join('.') || 'body',
            message: issue.message,
          });
        }
      } else {
        req.validatedBody = parsed.data;
      }
    }

    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_FAILED', 'Request validation failed.', details));
      return;
    }

    next();
  };
}

export function getValidatedBody<T>(req: Request): T {
  return req.validatedBody as T;
}

export function getValidatedQuery<T>(req: Request): T {
  return req.validatedQuery as T;
}

export function getValidatedParams<T>(req: Request): T {
  return req.validatedParams as T;
}
