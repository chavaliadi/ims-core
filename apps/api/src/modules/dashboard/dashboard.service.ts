import type { Kysely } from 'kysely';
import type { CurrentUser, DashboardSummaryDto, PlantMarkerDto } from '@ims/shared';
import type { Database } from '../../db/types.js';
import type { DashboardRepository } from './dashboard.repository.js';

export class DashboardService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: DashboardRepository,
  ) {}

  async getSummary(user: CurrentUser): Promise<DashboardSummaryDto> {
    return this.repo.getSummary(this.db, user);
  }

  async getPlants(): Promise<PlantMarkerDto[]> {
    return this.repo.getPlants(this.db);
  }
}
