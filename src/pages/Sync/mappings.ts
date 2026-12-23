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

// The transfer control has one key per source. A saved mapping can send that
// source to several targets with independent filters and field policies.
function indexTables(tables: TableItem[]) {
  const bySource = new Map<string, TableItem>();
  const repeated = new Set<string>();
  for (const table of tables) {
    if (bySource.has(table.sourceTable)) repeated.add(table.sourceTable);
    else bySource.set(table.sourceTable, table);
  }
  return { bySource, repeated };
}

export function readMapping(mapping?: MappingBlock) {
  const { bySource, repeated } = indexTables(mapping?.tables || []);
  const tables = [...bySource.values()];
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
    keys: [...bySource.keys()],
    repeatedSources: [...repeated],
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
  const originals = first?.tables || [];
  const { bySource, repeated } = indexTables(originals);
  const queries = new Map<string, Condition[]>();
  for (const condition of conditions) {
    if (!queries.has(condition.table)) queries.set(condition.table, []);
    queries.get(condition.table)?.push(condition);
  }
  let securityChanged = false;
  const edits = keys.map((sourceTable): TableItem => {
    const original = bySource.get(sourceTable);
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
  const selectedSources = new Set(keys);
  let tables = edits;
  if (repeated.size) {
    // Replace only the first occurrence. Keep later targets in their original
    // positions and append any newly selected sources.
    const pending = new Map(edits.map((item) => [item.sourceTable, item]));
    tables = [];
    for (const table of originals) {
      if (!selectedSources.has(table.sourceTable)) continue;
      tables.push(pending.get(table.sourceTable) ?? table);
      pending.delete(table.sourceTable);
    }
    for (const table of pending.values()) tables.push(table);
  }
  const mappings = [{ ...first, tables }, ...other];
  const removedSecurity = originals.some(
    (table) => !selectedSources.has(table.sourceTable) && table.fieldSecurity?.length,
  );
  const securityEnabled =
    !securityChanged && !removedSecurity && record?.securityEnabled !== undefined
      ? record.securityEnabled
      : mappings.some((block) => block.tables?.some((table) => table.fieldSecurity?.length));
  return { mappings, securityEnabled };
}
