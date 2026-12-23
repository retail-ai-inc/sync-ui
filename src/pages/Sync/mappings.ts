import type {
  AdvancedSettings,
  Condition,
  MappingBlock,
  SyncRecord,
  TableItem,
} from '@/services/ant-design-pro/syncTypes';

export type FieldOption = { encrypt: boolean; mask: boolean };
export type SecurityOptions = Record<string, Record<string, FieldOption>>;

export const defaults: AdvancedSettings = {
  syncIndexes: false,
  ignoreDeleteOps: false,
  uploadToGcs: false,
  gcsAddress: '',
};

function readConditions({ sourceTable: table, countQuery: query }: TableItem): Condition[] {
  // Some older records store the table name only on the enclosing mapping.
  if (query?.conditions?.length)
    return query.conditions.map((condition) => ({ ...condition, table }));
  if (!query?.enabled) return [];
  // Older tasks store two filters directly on the query.
  const conditions: Condition[] = [];
  if (query.companyId) {
    conditions.push({ table, field: 'companyId', operator: '=', value: query.companyId });
  }
  if (query.dateField) {
    conditions.push({
      table,
      field: query.dateField,
      operator: 'dateRange',
      value: query.dateRange || 'daily',
    });
  }
  return conditions;
}

export function readMapping(mapping?: MappingBlock) {
  const tables = mapping?.tables || [];
  const security: SecurityOptions = Object.create(null);
  const settings: Record<string, AdvancedSettings> = Object.create(null);
  for (const { sourceTable, fieldSecurity, advancedSettings } of tables) {
    settings[sourceTable] = { ...defaults, ...advancedSettings };
    security[sourceTable] = Object.fromEntries(
      (fieldSecurity || []).map(({ field, securityType }) => [
        field,
        { encrypt: securityType === 'encrypted', mask: securityType === 'masked' },
      ]),
    );
  }
  return {
    keys: tables.map(({ sourceTable }) => sourceTable),
    conditions: tables.flatMap(readConditions),
    settings,
    security,
  };
}

// The editor exposes the first mapping only. Preserve the other mappings,
// renamed targets, schema names and options that have no corresponding input.
export function writeMappings(
  record: SyncRecord | undefined,
  keys: string[],
  security: SecurityOptions,
  settings: Record<string, AdvancedSettings>,
  conditions: Condition[],
) {
  const [first, ...other] = record?.mappings || [];
  const previous = new Map(first?.tables?.map((item) => [item.sourceTable, item]));
  const queries = new Map<string, Condition[]>();
  for (const condition of conditions) {
    if (!queries.has(condition.table)) queries.set(condition.table, []);
    queries.get(condition.table)?.push(condition);
  }
  let securityChanged = false;
  const tables = keys.map((sourceTable): TableItem => {
    const original = previous.get(sourceTable);
    previous.delete(sourceTable);
    const table: TableItem = original ? { ...original } : { sourceTable, targetTable: sourceTable };
    const advanced = settings[sourceTable] || defaults;
    if (
      !original ||
      (Object.keys(defaults) as (keyof AdvancedSettings)[]).some(
        (key) => advanced[key] !== (original.advancedSettings?.[key] ?? defaults[key]),
      )
    ) {
      table.advancedSettings = { ...defaults, ...original?.advancedSettings, ...advanced };
    }

    const selected = Object.entries(security[sourceTable] || {})
      .filter(([, option]) => option.encrypt || option.mask)
      .map(([field, option]) => ({
        field,
        securityType: option.encrypt ? ('encrypted' as const) : ('masked' as const),
      }));
    const oldSecurity = original?.fieldSecurity || [];
    // A server may attach other policies or extra options to a field.
    const byField = new Map(oldSecurity.map((item) => [item.field, item]));
    const unsupported = oldSecurity.filter(
      ({ securityType }) => securityType !== 'encrypted' && securityType !== 'masked',
    );
    if (
      selected.length !== oldSecurity.length - unsupported.length ||
      selected.some((item) => byField.get(item.field)?.securityType !== item.securityType)
    ) {
      securityChanged = true;
      const edited = new Set(selected.map((item) => item.field));
      const policies = [
        ...unsupported.filter(({ field }) => !edited.has(field)),
        ...selected.map((item) => ({ ...byField.get(item.field), ...item })),
      ];
      if (policies.length) table.fieldSecurity = policies;
      else delete table.fieldSecurity;
    }

    const filters = queries.get(sourceTable) || [];
    const oldFilters = original ? readConditions(original) : [];
    const unchanged =
      filters.length === oldFilters.length &&
      filters.every(({ table, field, operator, value }, i) => {
        const old = oldFilters[i];
        return (
          old.table === table &&
          old.field === field &&
          old.operator === operator &&
          old.value === value
        );
      });
    if (!unchanged) {
      if (filters.length) table.countQuery = { enabled: true, conditions: filters };
      else delete table.countQuery;
    }
    return table;
  });
  const mappings = [{ ...first, tables }, ...other];
  const removedSecurity = [...previous.values()].some((table) => table.fieldSecurity?.length);
  const securityEnabled =
    !securityChanged && !removedSecurity && record?.securityEnabled !== undefined
      ? record.securityEnabled
      : mappings.some((block) => block.tables?.some((table) => table.fieldSecurity?.length));
  return { mappings, securityEnabled };
}
