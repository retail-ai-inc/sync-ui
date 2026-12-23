import type { BackupQuery, BackupRow } from '@/services/ant-design-pro/backup';

export interface QueryField {
  table: string;
  field: string;
  operator: string;
  value: string;
  key?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Keep the original JSON as the source of truth. Rendering it as strings and
// rebuilding it would drop extra range operators and change string IDs to numbers.
export function readQuery(raw: BackupRow['query']): BackupQuery | undefined {
  if (raw === undefined || raw === null || raw === '') return {};
  try {
    const data: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isObject(data) || !Object.values(data).every(isObject)) return undefined;
    return data as BackupQuery;
  } catch {
    return undefined;
  }
}

function display(value: unknown) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function queryRows(query: BackupQuery) {
  const rows: QueryField[] = [];
  for (const [table, conditions] of Object.entries(query)) {
    for (const [field, value] of Object.entries(conditions)) {
      if (field === '__dateRanges') continue;
      if (
        isObject(value) &&
        Object.keys(value).length &&
        Object.keys(value).every((op) => op.startsWith('$'))
      ) {
        for (const [key, item] of Object.entries(value)) {
          rows.push({ table, field, operator: key.slice(1), value: display(item), key });
        }
      } else {
        const date =
          isObject(value) && 'type' in value && 'startOffset' in value && 'endOffset' in value;
        rows.push({ table, field, operator: date ? 'dateRange' : 'eq', value: display(value) });
      }
    }
  }
  return rows;
}

function scalar(field: string, value: string) {
  if (field === '_id') return value;
  if (value === 'true' || value === 'false') return value === 'true';
  // Preserve zero-padded codes and integer IDs beyond JavaScript's safe range.
  if (!/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(value.trim())) return value;
  const number = Number(value);
  if (!Number.isFinite(number) || (Number.isInteger(number) && !Number.isSafeInteger(number)))
    return value;
  return number;
}

export function addFilter(
  query: BackupQuery,
  tables: string[],
  field: string,
  operator: string,
  input: string,
) {
  let value: unknown = scalar(field, input);
  if (operator === 'dateRange') {
    value = { type: 'daily', startOffset: -Number(input), endOffset: 0 };
  } else if (operator === 'in' || operator === 'nin') {
    if (input.trim().startsWith('[')) {
      value = JSON.parse(input);
    } else {
      const items = input.split(',').map((item) => item.trim());
      if (items.some((item) => !item))
        throw new Error('Remove empty entries or use a JSON array for empty strings.');
      value = items.map((item) => scalar(field, item));
    }
    if (!Array.isArray(value) || !value.length) throw new Error('Enter a list of values');
  }
  const next = { ...query };
  for (const table of tables) {
    const conditions = Object.prototype.hasOwnProperty.call(query, table) ? query[table] : {};
    const previous = conditions[field];
    const direct = operator === 'eq' || operator === 'dateRange';
    if (
      Object.prototype.hasOwnProperty.call(conditions, field) &&
      (direct ||
        !isObject(previous) ||
        !Object.keys(previous).every((key) => key.startsWith('$')) ||
        `$${operator}` in previous)
    ) {
      throw new Error('Remove the conflicting condition first.');
    }
    const filter = direct
      ? value
      : { ...(isObject(previous) ? previous : {}), [`$${operator}`]: value };
    Object.defineProperty(next, table, {
      value: { ...conditions, [field]: filter },
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return next;
}

export function removeFilter(query: BackupQuery, { table, field, key }: QueryField) {
  const conditions = { ...query[table] };
  const value = conditions[field];
  if (key && isObject(value)) {
    const rest = { ...value };
    delete rest[key];
    if (Object.keys(rest).length) conditions[field] = rest;
    else delete conditions[field];
  } else {
    delete conditions[field];
  }
  const next = { ...query, [table]: conditions };
  if (!Object.keys(conditions).length) delete next[table];
  return next;
}
