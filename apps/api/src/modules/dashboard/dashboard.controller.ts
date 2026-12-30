import type { RequestHandler } from 'express';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import type { DashboardService } from './dashboard.service.js';

export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  summary: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      res.status(200).json(await this.service.getSummary(user));
    } catch (error) {
      next(error);
    }
  };

  plants: RequestHandler = async (_req, res, next) => {
    try {
      res.status(200).json(await this.service.getPlants());
    } catch (error) {
      next(error);
    }
  };
}
