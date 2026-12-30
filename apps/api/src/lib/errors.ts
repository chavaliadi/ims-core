import type { ErrorCode } from '@ims/shared';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details: unknown[];

  constructor(statusCode: number, code: ErrorCode, message: string, details: unknown[] = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

interface PgErrorLike {
  code?: string;
  constraint?: string;
  detail?: string;
}

export function isPgError(error: unknown): error is PgErrorLike {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

export function mapPgError(error: unknown): AppError | null {
  if (!isPgError(error)) {
    return null;
  }

  switch (error.code) {
    case '23505':
      if (error.constraint === 'idx_approval_requests_one_open') {
        return new AppError(
          409,
          'OPEN_REQUEST_EXISTS',
          'This document already has a request under review.',
        );
      }
      if (error.constraint === 'idx_document_revisions_one_unfinished') {
        return new AppError(
          409,
          'CONFLICT',
          'This document already has a draft or pending revision.',
        );
      }
      return new AppError(409, 'CONFLICT', 'A record with the same unique value already exists.');
    case '23503':
      return new AppError(409, 'CONFLICT', 'Referenced record does not exist or is in use.');
    case '23514':
      return new AppError(400, 'VALIDATION_FAILED', 'The supplied values violate a data constraint.');
    case '22P02':
      return new AppError(400, 'VALIDATION_FAILED', 'One or more supplied values have an invalid format.');
    default:
      return null;
  }
}
