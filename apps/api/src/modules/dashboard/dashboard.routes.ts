import { Router, type RequestHandler } from 'express';
import type { DashboardController } from './dashboard.controller.js';

export function createDashboardRouter(
  controller: DashboardController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  router.get('/summary', requireAuth, controller.summary);
  router.get('/plants', requireAuth, controller.plants);
  return router;
}
