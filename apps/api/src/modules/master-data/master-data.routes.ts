import { Router, type RequestHandler } from 'express';
import {
  createCategoryBodySchema,
  createDivisionBodySchema,
  createSectionBodySchema,
  createSimpleMasterBodySchema,
  idParamSchema,
  lookupsQuerySchema,
  masterListQuerySchema,
  updateCategoryBodySchema,
  updateDivisionBodySchema,
  updateSectionBodySchema,
  updateSimpleMasterBodySchema,
} from '@ims/shared';
import { requireAnyRole } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import type { MasterDataController } from './master-data.controller.js';

export function createLookupsRouter(
  controller: MasterDataController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  router.get('/', requireAuth, validate({ query: lookupsQuerySchema }), controller.lookups);
  return router;
}

export function createMasterDataSetupRouter(
  controller: MasterDataController,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = requireAnyRole('IMS_ADMIN');

  router.get(
    '/divisions',
    requireAuth,
    adminOnly,
    validate({ query: masterListQuerySchema }),
    controller.listDivisions,
  );
  router.post(
    '/divisions',
    requireAuth,
    adminOnly,
    validate({ body: createDivisionBodySchema }),
    controller.createDivision,
  );
  router.patch(
    '/divisions/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateDivisionBodySchema }),
    controller.updateDivision,
  );

  router.get(
    '/departments',
    requireAuth,
    adminOnly,
    validate({ query: masterListQuerySchema }),
    controller.listDepartments,
  );
  router.post(
    '/departments',
    requireAuth,
    adminOnly,
    validate({ body: createSimpleMasterBodySchema }),
    controller.createDepartment,
  );
  router.patch(
    '/departments/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateSimpleMasterBodySchema }),
    controller.updateDepartment,
  );

  router.get(
    '/sections',
    requireAuth,
    adminOnly,
    validate({ query: masterListQuerySchema }),
    controller.listSections,
  );
  router.post(
    '/sections',
    requireAuth,
    adminOnly,
    validate({ body: createSectionBodySchema }),
    controller.createSection,
  );
  router.patch(
    '/sections/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateSectionBodySchema }),
    controller.updateSection,
  );

  router.get(
    '/standards',
    requireAuth,
    adminOnly,
    validate({ query: masterListQuerySchema }),
    controller.listStandards,
  );
  router.post(
    '/standards',
    requireAuth,
    adminOnly,
    validate({ body: createSimpleMasterBodySchema }),
    controller.createStandard,
  );
  router.patch(
    '/standards/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateSimpleMasterBodySchema }),
    controller.updateStandard,
  );

  router.get(
    '/categories',
    requireAuth,
    adminOnly,
    validate({ query: masterListQuerySchema }),
    controller.listCategories,
  );
  router.post(
    '/categories',
    requireAuth,
    adminOnly,
    validate({ body: createCategoryBodySchema }),
    controller.createCategory,
  );
  router.patch(
    '/categories/:id',
    requireAuth,
    adminOnly,
    validate({ params: idParamSchema, body: updateCategoryBodySchema }),
    controller.updateCategory,
  );

  return router;
}
