export interface HistoryQuery {
  limit: number;
  cursor: number | null;
}

export type HistoryQueryResult =
  | { ok: true; value: HistoryQuery }
  | { ok: false; errors: string[] };

export const DEFAULT_HISTORY_LIMIT = 50;
export const MAX_HISTORY_LIMIT = 100;

export function parseHistoryQuery(
  limitValue: string | null,
  cursorValue: string | null,
): HistoryQueryResult {
  const errors: string[] = [];
  let limit = DEFAULT_HISTORY_LIMIT;

  if (limitValue !== null && limitValue !== "") {
    const parsed = Number(limitValue);

    if (!Number.isInteger(parsed) || parsed <= 0) {
      errors.push("limit deve ser um inteiro positivo.");
    } else {
      limit = Math.min(parsed, MAX_HISTORY_LIMIT);
    }
  }

  let cursor: number | null = null;

  if (cursorValue !== null && cursorValue !== "") {
    const parsed = Number(cursorValue);

    if (!Number.isInteger(parsed) || parsed <= 0) {
      errors.push("cursor deve ser um inteiro positivo.");
    } else {
      cursor = parsed;
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: { limit, cursor } };
}
