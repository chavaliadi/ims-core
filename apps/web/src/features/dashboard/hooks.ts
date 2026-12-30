import { useQuery } from '@tanstack/react-query';
import { fetchDashboardPlants, fetchDashboardSummary } from './api';

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: fetchDashboardSummary,
  });
}

export function useDashboardPlants() {
  return useQuery({
    queryKey: ['dashboard', 'plants'],
    queryFn: fetchDashboardPlants,
  });
}
