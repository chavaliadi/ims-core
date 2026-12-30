import { sql } from 'kysely';
import {
  PYRAMID_LEVEL_LABELS,
  PYRAMID_LEVELS,
  type CurrentUser,
  type DashboardSummaryDto,
  type PlantMarkerDto,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { toNullableNum, toNum } from '../../lib/pagination.js';
import { isImsAdmin, userScopedDivisionIds } from '../../lib/visibility.js';

export class DashboardRepository {
  async getSummary(db: DbClient, user: CurrentUser): Promise<DashboardSummaryDto> {
    const divisionIds = userScopedDivisionIds(user).map(String);
    const hasScope = isImsAdmin(user) || divisionIds.length > 0;

    const [approvedTotal, approvedOwn, reviewTotal, reviewOwn, rejectedTotal, rejectedOwn, deletedTotal, deletedOwn, pyramidRows] =
      await Promise.all([
        db
          .selectFrom('documents')
          .select((eb) => eb.fn.countAll<string>().as('cnt'))
          .where('state', '=', 'PUBLISHED')
          .executeTakeFirstOrThrow(),
        hasScope
          ? (isImsAdmin(user)
              ? db
                  .selectFrom('documents')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('state', '=', 'PUBLISHED')
                  .executeTakeFirstOrThrow()
              : db
                  .selectFrom('documents')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('state', '=', 'PUBLISHED')
                  .where('division_id', 'in', divisionIds)
                  .executeTakeFirstOrThrow())
          : Promise.resolve({ cnt: '0' }),
        db
          .selectFrom('approval_requests')
          .select((eb) => eb.fn.countAll<string>().as('cnt'))
          .where('status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
          .executeTakeFirstOrThrow(),
        hasScope
          ? (isImsAdmin(user)
              ? db
                  .selectFrom('approval_requests')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
                  .executeTakeFirstOrThrow()
              : db
                  .selectFrom('approval_requests as ar')
                  .innerJoin('documents as d', 'd.id', 'ar.document_id')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('ar.status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
                  .where('d.division_id', 'in', divisionIds)
                  .executeTakeFirstOrThrow())
          : Promise.resolve({ cnt: '0' }),
        db
          .selectFrom('document_revisions')
          .select((eb) => eb.fn.countAll<string>().as('cnt'))
          .where('status', '=', 'REJECTED')
          .executeTakeFirstOrThrow(),
        hasScope
          ? (isImsAdmin(user)
              ? db
                  .selectFrom('document_revisions')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('status', '=', 'REJECTED')
                  .executeTakeFirstOrThrow()
              : db
                  .selectFrom('document_revisions as r')
                  .innerJoin('documents as d', 'd.id', 'r.document_id')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('r.status', '=', 'REJECTED')
                  .where('d.division_id', 'in', divisionIds)
                  .executeTakeFirstOrThrow())
          : Promise.resolve({ cnt: '0' }),
        db
          .selectFrom('documents')
          .select((eb) => eb.fn.countAll<string>().as('cnt'))
          .where('state', '=', 'DELETED')
          .executeTakeFirstOrThrow(),
        hasScope
          ? (isImsAdmin(user)
              ? db
                  .selectFrom('documents')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('state', '=', 'DELETED')
                  .executeTakeFirstOrThrow()
              : db
                  .selectFrom('documents')
                  .select((eb) => eb.fn.countAll<string>().as('cnt'))
                  .where('state', '=', 'DELETED')
                  .where('division_id', 'in', divisionIds)
                  .executeTakeFirstOrThrow())
          : Promise.resolve({ cnt: '0' }),
        db
          .selectFrom('documents as d')
          .innerJoin('categories as c', 'c.id', 'd.category_id')
          .select([
            'c.pyramid_level',
            sql<string>`count(*)`.as('cnt'),
          ])
          .where('d.state', '=', 'PUBLISHED')
          .where('c.pyramid_level', 'is not', null)
          .groupBy('c.pyramid_level')
          .execute(),
      ]);

    const pyramidCounts = new Map<number, number>();
    for (const row of pyramidRows) {
      if (row.pyramid_level !== null) {
        pyramidCounts.set(row.pyramid_level, toNum(row.cnt));
      }
    }

    return {
      approved: { ownDivision: toNum(approvedOwn.cnt), total: toNum(approvedTotal.cnt) },
      underReview: { ownDivision: toNum(reviewOwn.cnt), total: toNum(reviewTotal.cnt) },
      rejected: { ownDivision: toNum(rejectedOwn.cnt), total: toNum(rejectedTotal.cnt) },
      deleted: { ownDivision: toNum(deletedOwn.cnt), total: toNum(deletedTotal.cnt) },
      pyramid: PYRAMID_LEVELS.map((level) => ({
        level,
        label: PYRAMID_LEVEL_LABELS[level],
        count: pyramidCounts.get(level) ?? 0,
      })),
    };
  }

  async getPlants(db: DbClient): Promise<PlantMarkerDto[]> {
    const [divisions, publishedCounts, reviewCounts] = await Promise.all([
      db
        .selectFrom('divisions')
        .select(['id', 'code', 'name', 'latitude', 'longitude'])
        .where('is_active', '=', true)
        .orderBy('code', 'asc')
        .execute(),
      db
        .selectFrom('documents')
        .select(['division_id', sql<string>`count(*)`.as('cnt')])
        .where('state', '=', 'PUBLISHED')
        .groupBy('division_id')
        .execute(),
      db
        .selectFrom('approval_requests as ar')
        .innerJoin('documents as d', 'd.id', 'ar.document_id')
        .select(['d.division_id', sql<string>`count(*)`.as('cnt')])
        .where('ar.status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
        .groupBy('d.division_id')
        .execute(),
    ]);

    const pubMap = new Map(publishedCounts.map((r) => [r.division_id, toNum(r.cnt)]));
    const revMap = new Map(reviewCounts.map((r) => [r.division_id, toNum(r.cnt)]));

    return divisions.map((d) => ({
      id: toNum(d.id),
      code: d.code,
      name: d.name,
      latitude: toNullableNum(d.latitude),
      longitude: toNullableNum(d.longitude),
      publishedCount: pubMap.get(d.id) ?? 0,
      underReviewCount: revMap.get(d.id) ?? 0,
    }));
  }
}
