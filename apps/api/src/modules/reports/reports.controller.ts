import type { RequestHandler } from 'express';
import type { ReportParams, ReportQuery } from '@ims/shared';
import { getAuthenticatedUser } from '../../middleware/auth.js';
import { getValidatedParams, getValidatedQuery } from '../../middleware/validate.js';
import type { ReportsService } from './reports.service.js';

export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  get: RequestHandler = async (req, res, next) => {
    try {
      const user = getAuthenticatedUser(req);
      const params = getValidatedParams<ReportParams>(req);
      const query = getValidatedQuery<ReportQuery>(req);

      if (query.format === 'xlsx') {
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="ims-report-${params.type}.xlsx"`,
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        await this.service.streamExcel(params.type, user, query, res, {
          ip: req.ip,
          requestId: req.requestId,
        });
        return;
      }

      res.status(200).json(await this.service.getJson(params.type, user, query));
    } catch (error) {
      next(error);
    }
  };
}
