import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { AppError, mapPgError } from '../lib/errors.js';

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'The requested resource was not found.'));
};

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const requestId = req.requestId ?? 'req_unknown';

    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          requestId,
        },
      });
      return;
    }

    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: unknown }).type === 'entity.parse.failed'
    ) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Request body must be valid JSON.',
          details: [],
          requestId,
        },
      });
      return;
    }

    const mappedPg = mapPgError(err);
    if (mappedPg) {
      res.status(mappedPg.statusCode).json({
        error: {
          code: mappedPg.code,
          message: mappedPg.message,
          details: mappedPg.details,
          requestId,
        },
      });
      return;
    }

    logger.error({ err, requestId, method: req.method, path: req.path }, 'Unhandled server error');

    res.status(500).json({
      error: {
        code: 'INTERNAL',
        message: 'An unexpected error occurred. Please try again later.',
        details: [],
        requestId,
      },
    });
  };
}
