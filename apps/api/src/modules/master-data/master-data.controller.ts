import type { Request, RequestHandler } from 'express';
import type { LookupsQuery, MasterListQuery } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedBody, getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { MasterDataService } from './master-data.service.js';

function actorMeta(req: Request) {
  const actor = getAuthenticatedUser(req);
  return { actorId: actor.id, ip: req.ip, requestId: req.requestId };
}

export class MasterDataController {
  constructor(private readonly service: MasterDataService) {}

  lookups: RequestHandler = async (req, res, next) => {
    try {
      const query = getValidatedQuery<LookupsQuery>(req);
      res.status(200).json(await this.service.getLookups(query));
    } catch (error) {
      next(error);
    }
  };

  listDivisions: RequestHandler = async (req, res, next) => {
    try {
      res.status(200).json(await this.service.listDivisions(getValidatedQuery<MasterListQuery>(req)));
    } catch (error) {
      next(error);
    }
  };

  createDivision: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<{
        code: string;
        name: string;
        latitude?: number | null;
        longitude?: number | null;
        isActive?: boolean;
      }>(req);
      res.status(201).json(await this.service.createDivision(body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  updateDivision: RequestHandler = async (req, res, next) => {
    try {
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<{
        code?: string;
        name?: string;
        latitude?: number | null;
        longitude?: number | null;
        isActive?: boolean;
      }>(req);
      res.status(200).json(await this.service.updateDivision(params.id, body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  listDepartments: RequestHandler = async (req, res, next) => {
    try {
      res.status(200).json(await this.service.listDepartments(getValidatedQuery<MasterListQuery>(req)));
    } catch (error) {
      next(error);
    }
  };

  createDepartment: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<{ code: string; name: string; isActive?: boolean }>(req);
      res.status(201).json(await this.service.createDepartment(body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  updateDepartment: RequestHandler = async (req, res, next) => {
    try {
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<{ code?: string; name?: string; isActive?: boolean }>(req);
      res.status(200).json(await this.service.updateDepartment(params.id, body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  listSections: RequestHandler = async (req, res, next) => {
    try {
      res.status(200).json(await this.service.listSections(getValidatedQuery<MasterListQuery>(req)));
    } catch (error) {
      next(error);
    }
  };

  createSection: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<{
        divisionId: number;
        departmentId: number;
        code: string;
        name: string;
        isActive?: boolean;
      }>(req);
      res.status(201).json(await this.service.createSection(body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  updateSection: RequestHandler = async (req, res, next) => {
    try {
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<{
        divisionId?: number;
        departmentId?: number;
        code?: string;
        name?: string;
        isActive?: boolean;
      }>(req);
      res.status(200).json(await this.service.updateSection(params.id, body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  listStandards: RequestHandler = async (req, res, next) => {
    try {
      res.status(200).json(await this.service.listStandards(getValidatedQuery<MasterListQuery>(req)));
    } catch (error) {
      next(error);
    }
  };

  createStandard: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<{ code: string; name: string; isActive?: boolean }>(req);
      res.status(201).json(await this.service.createStandard(body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  updateStandard: RequestHandler = async (req, res, next) => {
    try {
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<{ code?: string; name?: string; isActive?: boolean }>(req);
      res.status(200).json(await this.service.updateStandard(params.id, body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  listCategories: RequestHandler = async (req, res, next) => {
    try {
      res.status(200).json(await this.service.listCategories(getValidatedQuery<MasterListQuery>(req)));
    } catch (error) {
      next(error);
    }
  };

  createCategory: RequestHandler = async (req, res, next) => {
    try {
      const body = getValidatedBody<{
        code: string;
        name: string;
        pyramidLevel?: number | null;
        isActive?: boolean;
      }>(req);
      res.status(201).json(await this.service.createCategory(body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };

  updateCategory: RequestHandler = async (req, res, next) => {
    try {
      const params = getValidatedParams<{ id: number }>(req);
      const body = getValidatedBody<{
        code?: string;
        name?: string;
        pyramidLevel?: number | null;
        isActive?: boolean;
      }>(req);
      res.status(200).json(await this.service.updateCategory(params.id, body, actorMeta(req)));
    } catch (error) {
      next(error);
    }
  };
}
