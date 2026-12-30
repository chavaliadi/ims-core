import { Router, type RequestHandler } from 'express';
import { reportParamsSchema, reportQuerySchema } from '@ims/shared';
import { validate } from '../../middleware/validate.js';
import type { ReportsController } from './reports.controller.js';

export function createReportsRouter(
  controller: ReportsController,
  requireAuth: RequestHandler,
  exportRateLimiter: RequestHandler,
): Router {
  const router = Router();

  const conditionalExportLimiter: RequestHandler = (req, res, next) => {
    if (req.query.format === 'xlsx') {
      exportRateLimiter(req, res, next);
      return;
    }
    next();
  };

  router.get(
    '/:type',
    requireAuth,
    validate({ params: reportParamsSchema, query: reportQuerySchema }),
    conditionalExportLimiter,
    controller.get,
  );

  return router;
}
