import type { RequestHandler } from 'express';
import type { ApproveRequestBody, RejectRequestBody, RequestListQuery } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedBody, getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { RequestsService } from './requests.service.js';

export class RequestsController {
  constructor(private readonly service: RequestsService) {}

  list: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const query = getValidatedQuery<RequestListQuery>(req);
      res.status(200).json(await this.service.list(user, query));
    } catch (error) {
      next(error);
    }
  };

  detail: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      res.status(200).json(await this.service.getDetail(user, params.id));
    } catch (error) {
      next(error);
    }
  };

  approve: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<ApproveRequestBody>(req);
      const result = await this.service.approve(user, params.id, body, {
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  reject: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<RejectRequestBody>(req);
      const result = await this.service.reject(user, params.id, body, {
        ip: req.ip,
        requestId: req.requestId,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
