export interface ParsedSort<TColumn extends string> {
  column: TColumn;
  direction: 'asc' | 'desc';
}

export function parseSort<TColumn extends string>(
  sort: string | undefined,
  allowList: Record<string, TColumn>,
  fallback: ParsedSort<TColumn>,
): ParsedSort<TColumn> {
  if (!sort) {
    return fallback;
  }

  const descending = sort.startsWith('-');
  const rawKey = descending ? sort.slice(1) : sort;
  const column = allowList[rawKey];
  if (!column) {
    return fallback;
  }

  return {
    column,
    direction: descending ? 'desc' : 'asc',
  };
}

export function toOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

export function toNum(value: string | number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(num)) {
    throw new Error(`Value ${String(value)} is not a safe integer`);
  }
  return num;
}

export function toNullableNum(value: string | number | null): number | null {
  if (value === null) {
    return null;
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`Value ${String(value)} is not a finite number`);
  }
  return num;
}

export function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export function todayInIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function normalizeFreeText(value: string | undefined): string {
  return (value ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}
