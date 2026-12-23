import { readMapping, writeMappings } from './mappings';
import type { SyncRecord } from '@/services/ant-design-pro/syncTypes';

const table = {
  sourceTable: 'payments',
  targetTable: 'payments_archive',
  advancedSettings: { ignoreDeleteOps: true, maxRetries: 4 },
  fieldSecurity: [{ field: 'card.number', securityType: 'masked' as const }],
  countQuery: {
    enabled: true,
    conditions: [{ table: 'payments', field: 'total', operator: '>', value: '0' }],
  },
};

describe('sync mapping edits', () => {
  it('keeps repeated source tables in order and edits only their first target', () => {
    const other = { sourceTable: 'orders', targetTable: 'orders' };
    const second = { ...table, targetTable: 'payments_report' };
    const first = {
      tables: [{ sourceTable: 'payments', targetTable: 'payments_daily' }, other, second],
    };
    const record = { mappings: [first], securityEnabled: true };
    const { keys, repeatedSources, security, settings, conditions } = readMapping(first);
    expect(keys).toEqual(['payments', 'orders']);
    expect(repeatedSources).toEqual(['payments']);
    expect(conditions).toEqual([]);
    expect(writeMappings(record, keys, security, settings, conditions)).toEqual(record);
    settings.payments.syncIndexes = true;
    const result = writeMappings(record, [...keys, 'users'], security, settings, conditions);
    const tables = result.mappings[0].tables;
    expect(tables?.[0].advancedSettings?.syncIndexes).toBe(true);
    expect(tables?.[2]).toEqual(second);
    expect(tables?.[3].sourceTable).toBe('users');
    expect(writeMappings(record, ['orders'], security, settings, conditions)).toEqual({
      mappings: [{ tables: [other] }],
      securityEnabled: false,
    });
  });

  it('keeps schema names, target names, unexposed settings and additional blocks', () => {
    const first = { sourceSchema: 'app', targetSchema: 'replica', tables: [table] };
    const second = { sourceDatabase: 'other', tables: [] };
    const record: SyncRecord = { mappings: [first, second] };
    const { keys, security, settings, conditions } = readMapping(first);
    settings.payments.syncIndexes = true;
    const result = writeMappings(record, keys, security, settings, conditions);
    expect(result.securityEnabled).toBe(true);
    expect(result.mappings[0]).toMatchObject(first);
    expect(result.mappings[0].tables?.[0].advancedSettings).toMatchObject({
      syncIndexes: true,
      maxRetries: 4,
    });
    expect(result.mappings[1]).toEqual(second);
    expect(table.advancedSettings).not.toHaveProperty('syncIndexes');
  });

  it('does not retain security from a table removed from the replication scope', () => {
    const first = { tables: [table] };
    const { security, settings, conditions } = readMapping(first);
    expect(writeMappings({ mappings: [first] }, [], security, settings, conditions)).toEqual({
      mappings: [{ tables: [] }],
      securityEnabled: false,
    });
  });

  it('removes explicitly cleared filters and security', () => {
    const result = writeMappings({ mappings: [{ tables: [table] }] }, ['payments'], {}, {}, []);
    expect(result.mappings[0].tables?.[0]).not.toHaveProperty('countQuery');
    expect(result.mappings[0].tables?.[0]).not.toHaveProperty('fieldSecurity');
  });

  it('keeps legacy filters intact until changed', () => {
    const countQuery = { enabled: true, companyId: '0003', dateField: 'createdAt' };
    const first = { tables: [{ ...table, countQuery }] };
    const { keys, security, settings, conditions } = readMapping(first);
    expect(conditions.map((c) => c.value)).toEqual(['0003', 'daily']);
    const result = writeMappings({ mappings: [first] }, keys, security, settings, conditions);
    expect(result.mappings[0].tables?.[0].countQuery).toEqual(countQuery);
  });

  it('preserves explicit security, field options and sparse defaults when renaming a task', () => {
    const first = {
      tables: [{ ...table, fieldSecurity: [{ ...table.fieldSecurity[0], extra: 'keep' }] }],
    };
    const record = { mappings: [first], securityEnabled: false };
    const { keys, security, settings, conditions } = readMapping(first);
    expect(writeMappings(record, keys, security, settings, conditions)).toEqual(record);
    security.payments['card.number'] = { encrypt: true, mask: false };
    const changed = writeMappings(record, keys, security, settings, conditions);
    expect(changed.securityEnabled).toBe(true);
    expect(changed.mappings[0].tables?.[0].fieldSecurity).toEqual([
      { field: 'card.number', securityType: 'encrypted', extra: 'keep' },
    ]);
  });

  it('retains table-local conditions and policies the editor does not manage', () => {
    const countQuery = {
      enabled: true,
      conditions: [{ field: 'code', operator: '=', value: '001' }],
    };
    const policy = { field: 'reference', securityType: 'custom' };
    const first = {
      tables: [{ ...table, fieldSecurity: [policy, ...table.fieldSecurity], countQuery }],
    };
    const record = { mappings: [first], securityEnabled: true };
    const { keys, security, settings, conditions } = readMapping(first);
    expect(conditions[0].table).toBe('payments');
    expect(writeMappings(record, keys, security, settings, conditions)).toEqual(record);
    delete security.payments['card.number'];
    const updated = writeMappings(record, keys, security, settings, conditions);
    expect(updated.mappings[0].tables?.[0].fieldSecurity).toEqual([policy]);
    expect(updated.mappings[0].tables?.[0].countQuery).toEqual(countQuery);
  });

  it('handles empty tables and records that have no mapping yet', () => {
    expect(readMapping({ tables: null }).keys).toEqual([]);
    expect(writeMappings(undefined, ['orders'], {}, {}, []).mappings[0].tables).toMatchObject([
      { sourceTable: 'orders', targetTable: 'orders' },
    ]);
  });
});
