import type { RequestHandler } from 'express';
import type { NotificationsQuery } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { NotificationsService } from './notifications.service.js';

export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  list: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const query = getValidatedQuery<NotificationsQuery>(req);
      const result = await this.service.list(user.id, query);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  markRead: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      await this.service.markRead(user.id, params.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  markAllRead: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      await this.service.markAllRead(user.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
