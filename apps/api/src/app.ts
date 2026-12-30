import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Kysely } from 'kysely';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { AppEnv } from './config/env.js';
import type { Database } from './db/types.js';
import type { StorageService } from './storage/StorageService.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { createSessionMiddleware } from './middleware/session.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createHeavyActionRateLimiter,
} from './middleware/rate-limit.js';
import { createOriginCheckMiddleware } from './middleware/origin-check.js';
import { createRequireAuthMiddleware } from './middleware/auth.js';
import { createUploadMiddleware } from './middleware/upload.js';
import { createErrorHandler, notFoundHandler } from './middleware/error.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import { AuthService } from './modules/auth/auth.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { OpenIdConnectClient, type OidcClient } from './modules/auth/oidc.js';
import { UsersRepository } from './modules/users/users.repository.js';
import { UsersService } from './modules/users/users.service.js';
import { UsersController } from './modules/users/users.controller.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { MasterDataRepository } from './modules/master-data/master-data.repository.js';
import { MasterDataService } from './modules/master-data/master-data.service.js';
import { MasterDataController } from './modules/master-data/master-data.controller.js';
import {
  createLookupsRouter,
  createMasterDataSetupRouter,
} from './modules/master-data/master-data.routes.js';
import { ApproverMappingsRepository } from './modules/approver-mappings/approver-mappings.repository.js';
import { ApproverMappingsService } from './modules/approver-mappings/approver-mappings.service.js';
import { ApproverMappingsController } from './modules/approver-mappings/approver-mappings.controller.js';
import { createApproverMappingsRouter } from './modules/approver-mappings/approver-mappings.routes.js';
import { NotificationsRepository } from './modules/notifications/notifications.repository.js';
import { NotificationsService } from './modules/notifications/notifications.service.js';
import { NotificationsController } from './modules/notifications/notifications.controller.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { DocumentsRepository } from './modules/documents/documents.repository.js';
import { DocumentsService } from './modules/documents/documents.service.js';
import { DocumentsController } from './modules/documents/documents.controller.js';
import { createDocumentsRouter } from './modules/documents/documents.routes.js';
import { RequestsRepository } from './modules/requests/requests.repository.js';
import { RequestsService } from './modules/requests/requests.service.js';
import { RequestsController } from './modules/requests/requests.controller.js';
import { createRequestsRouter } from './modules/requests/requests.routes.js';
import { DashboardRepository } from './modules/dashboard/dashboard.repository.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { DashboardController } from './modules/dashboard/dashboard.controller.js';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { ReportsRepository } from './modules/reports/reports.repository.js';
import { ReportsService } from './modules/reports/reports.service.js';
import { ReportsController } from './modules/reports/reports.controller.js';
import { createReportsRouter } from './modules/reports/reports.routes.js';

export interface AppDependencies {
  env: AppEnv;
  db: Kysely<Database>;
  pool: pg.Pool;
  storage: StorageService;
  logger: Logger;
  oidcClient?: OidcClient | null;
}

export function createApp(deps: AppDependencies): Express {
  const { env, db, pool, storage, logger } = deps;
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  // Global middleware order per blueprint 5.4:
  // request-id -> logger -> helmet -> session -> rate-limit -> origin-check -> JSON body -> routes -> error
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId,
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          frameAncestors: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(createSessionMiddleware(pool, env));
  app.use('/api/v1', createApiRateLimiter());
  app.use(createOriginCheckMiddleware(env.WEB_ORIGIN));
  app.use(express.json({ limit: '1mb' }));

  const oidcClient =
    deps.oidcClient !== undefined
      ? deps.oidcClient
      : env.AUTH_DEV_LOGIN
        ? null
        : new OpenIdConnectClient(env);

  const authRepo = new AuthRepository();
  const authService = new AuthService(db, authRepo, env, oidcClient);
  const authController = new AuthController(authService, env.NODE_ENV === 'production');
  const requireAuth = createRequireAuthMiddleware(authService);
  const authRateLimiter = createAuthRateLimiter();
  const heavyRateLimiter = createHeavyActionRateLimiter();

  const usersRepo = new UsersRepository();
  const usersService = new UsersService(db, usersRepo);
  const usersController = new UsersController(usersService);

  const masterRepo = new MasterDataRepository();
  const masterService = new MasterDataService(db, masterRepo);
  const masterController = new MasterDataController(masterService);

  const approverRepo = new ApproverMappingsRepository();
  const approverService = new ApproverMappingsService(db, approverRepo);
  const approverController = new ApproverMappingsController(approverService);

  const notificationsRepo = new NotificationsRepository();
  const notificationsService = new NotificationsService(db, notificationsRepo);
  const notificationsController = new NotificationsController(notificationsService);

  const documentsRepo = new DocumentsRepository();
  const documentsService = new DocumentsService(
    db,
    documentsRepo,
    approverRepo,
    notificationsRepo,
    storage,
  );
  const documentsController = new DocumentsController(documentsService);

  const requestsRepo = new RequestsRepository();
  const requestsService = new RequestsService(db, requestsRepo, approverRepo, notificationsRepo);
  const requestsController = new RequestsController(requestsService);

  const dashboardRepo = new DashboardRepository();
  const dashboardService = new DashboardService(db, dashboardRepo);
  const dashboardController = new DashboardController(dashboardService);

  const reportsRepo = new ReportsRepository();
  const reportsService = new ReportsService(db, reportsRepo);
  const reportsController = new ReportsController(reportsService);

  const requiredUpload = createUploadMiddleware(env.MAX_UPLOAD_MB, { required: true });
  const optionalUpload = createUploadMiddleware(env.MAX_UPLOAD_MB, { required: false });

  const api = express.Router();
  api.use(
    '/auth',
    createAuthRouter(
      authController,
      requireAuth,
      authRateLimiter,
      env.AUTH_DEV_LOGIN && env.NODE_ENV !== 'production',
    ),
  );
  api.use('/lookups', createLookupsRouter(masterController, requireAuth));
  api.use('/setup/users', createUsersRouter(usersController, requireAuth));
  api.use('/setup/approver-mappings', createApproverMappingsRouter(approverController, requireAuth));
  api.use('/setup', createMasterDataSetupRouter(masterController, requireAuth));
  api.use(
    '/documents',
    createDocumentsRouter({
      controller: documentsController,
      requireAuth,
      uploadRateLimiter: heavyRateLimiter,
      requiredUpload,
      optionalUpload,
    }),
  );
  api.use('/requests', createRequestsRouter(requestsController, requireAuth));
  api.use('/notifications', createNotificationsRouter(notificationsController, requireAuth));
  api.use('/dashboard', createDashboardRouter(dashboardController, requireAuth));
  api.use('/reports', createReportsRouter(reportsController, requireAuth, heavyRateLimiter));

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));

  return app;
}
