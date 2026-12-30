import type { RequestHandler } from 'express';
import type { CreateUserBody, MasterListQuery, UpdateUserBody } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedBody, getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { UsersService } from './users.service.js';

export class UsersController {
  constructor(private readonly service: UsersService) {}

  list: RequestHandler = async (req, res, next) => {
    try {
      const query = getValidatedQuery<MasterListQuery>(req);
      const result = await this.service.list(query);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  create: RequestHandler = async (req, res, next) => {
    try {
      const actor = getAuthenticatedUser(req);
      const body = getValidatedBody<CreateUserBody>(req);
      const created = await this.service.create(body, {
        actorId: actor.id,
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  update: RequestHandler = async (req, res, next) => {
    try {
      const actor = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<UpdateUserBody>(req);
      const updated = await this.service.update(params.id, body, {
        actorId: actor.id,
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };
}
