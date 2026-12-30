import type { DashboardSummaryDto, PlantMarkerDto } from '@ims/shared';
import { apiRequest } from '../../lib/apiClient';

export function fetchDashboardSummary(): Promise<DashboardSummaryDto> {
  return apiRequest<DashboardSummaryDto>('/dashboard/summary');
}

export function fetchDashboardPlants(): Promise<PlantMarkerDto[]> {
  return apiRequest<PlantMarkerDto[]>('/dashboard/plants');
}
