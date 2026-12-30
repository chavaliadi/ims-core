import type { RequestHandler } from 'express';
import type { ApproverMappingQuery, CreateApproverMappingBody } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedBody, getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { ApproverMappingsService } from './approver-mappings.service.js';

export class ApproverMappingsController {
  constructor(private readonly service: ApproverMappingsService) {}

  list: RequestHandler = async (req, res, next) => {
    try {
      const query = getValidatedQuery<ApproverMappingQuery>(req);
      res.status(200).json(await this.service.list(query));
    } catch (error) {
      next(error);
    }
  };

  create: RequestHandler = async (req, res, next) => {
    try {
      const actor = getAuthenticatedUser(req);
      const body = getValidatedBody<CreateApproverMappingBody>(req);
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

  deactivate: RequestHandler = async (req, res, next) => {
    try {
      const actor = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      await this.service.deactivate(params.id, {
        actorId: actor.id,
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
