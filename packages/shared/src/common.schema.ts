import { z } from 'zod';
import { ERROR_CODES } from './errors.js';

export const positiveIntIdSchema = z.coerce
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

export const idParamSchema = z.strictObject({
  id: positiveIntIdSchema,
});

export const uuidSchema = z.uuid();

export const paginationQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().trim().min(1).max(64).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}

export const apiErrorDetailSchema = z.record(z.string(), z.unknown());

export const apiErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    details: z.array(z.unknown()),
    requestId: z.string(),
  }),
});

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

export const isoDateTimeStringSchema = z.iso.datetime({ offset: true });
export const isoDateStringSchema = z.iso.date();

export const booleanQuerySchema = z.preprocess((val) => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return val;
}, z.boolean());

export const nonEmptyTrimmedString = (max: number) => z.string().trim().min(1).max(max);
