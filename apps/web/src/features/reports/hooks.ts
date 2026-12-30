import { useQuery } from '@tanstack/react-query';
import type { ReportType } from '@ims/shared';
import { fetchReport, type ReportFilterParams } from './api';

export function useReport(type: ReportType, params: ReportFilterParams) {
  return useQuery({
    queryKey: ['reports', type, params],
    queryFn: () => fetchReport(type, params),
  });
}
