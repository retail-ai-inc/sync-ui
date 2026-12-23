import { filterJobs, formValues, matchTables, selectedFieldNames, toJob, toRequest } from './jobs';
import { addFilter, queryRows, readQuery, removeFilter } from './queries';

const row = {
  id: 42,
  name: 'daily export',
  database: {
    url: '[::1]:27017',
    database: 'app',
    username: 'tester',
    password: '********',
    tables: ['items'],
    fields: { items: 'sku', orders: ['all', 'id'] },
  },
  destination: { gcsPath: 'gs://example/bucket', fileNamePattern: 'daily', option: 'keep' },
  lastBackupTime: '2026-09-01 10:00:00',
  lastRunTime: '2026-09-02 10:00:00',
  lastRunMessage: 'failed to export',
  lastRunStatus: 'failed',
  query: { items: { sku: '001', count: { $gte: 2, $lt: 9 } } },
};

describe('backup workflows', () => {
  it('keeps explicit selections when a column is named all or missing from a schema sample', () => {
    const fields = [{ name: 'id' }, { name: 'all' }, { name: 'total' }];
    const selected = ['id', 'all'];
    expect(
      toJob({ id: 1, database: { fields: { items: selected } } }).database.fields.items,
    ).toEqual(selected);
    expect(selectedFieldNames(['all', 'id'], fields)).toEqual(selected);
    expect(selectedFieldNames(['all'], fields)).toBeUndefined();
    expect(selectedFieldNames(['id', 'all', 'missing'], fields)).toEqual(['id', 'all', 'missing']);
    expect(selectedFieldNames(['id', 'all', 'total'], fields)).toEqual(['all']);
    expect(selectedFieldNames([], fields)).toEqual([]);
  });

  it('uses the last run rather than an older success for the outcome and time', () => {
    const job = toJob(row);
    expect(job.id).toBe('42');
    expect(job.lastExecution).toEqual({
      status: 'failed',
      time: row.lastRunTime,
      message: row.lastRunMessage,
    });
    expect(toJob({ id: 1 }).lastExecution).toBeUndefined();
    expect(toJob({ id: 1, lastBackupTime: row.lastBackupTime }).lastExecution?.status).toBe(
      'success',
    );
    expect(toJob({ ...row, lastRunStatus: 'pending' }).lastExecution?.status).toBe('running');
  });

  it('preserves masked credentials, other destination fields and JSON filters on edit', () => {
    const job = toJob(row);
    const values = formValues(job);
    expect(values.host).toBe('[::1]');
    expect(values.port).toBe('27017');
    const body = toRequest(
      values,
      {
        tableSelectionMode: 'fixed',
        selectedFields: job.database.fields,
        regexPattern: 'old',
        query: row.query,
      },
      job.database.tables,
      job,
    );
    expect(body.database).toEqual({ ...row.database, fields: { items: ['sku'], orders: ['all'] } });
    expect(body.destination).toEqual(row.destination);
    expect(body.query).toEqual(row.query);
    expect(body.backupType).toBe('incremental');
    expect(body.regexPattern).toBe('');
  });

  it('keeps an explicit backup type when editing only the destination of a legacy workflow', () => {
    const job = toJob({ ...row, query: JSON.stringify(row.query), backupType: 'full' });
    const selection = {
      tableSelectionMode: job.tableSelectionMode,
      regexPattern: '',
      selectedFields: {},
      query: job.query!,
    };
    const values = { ...formValues(job), fileNamePattern: 'weekly' };
    const body = toRequest(values, selection, job.database.tables, job);
    expect(body.query).toEqual(row.query);
    expect(body.backupType).toBe('full');
    const changed = {
      ...selection,
      query: addFilter(job.query!, ['items'], 'active', 'eq', 'true'),
    };
    expect(toRequest(values, changed, job.database.tables, job).backupType).toBe('incremental');
  });

  it('filters fresh list data by table, database, workflow name and destination', () => {
    const jobs = [toJob(row), toJob({ id: 2, name: 'other' })];
    for (const text of [' ITEMS ', 'APP', 'daily', 'example']) {
      expect(filterJobs(jobs, text)).toEqual([jobs[0]]);
    }
    expect(filterJobs(jobs, '')).toEqual(jobs);
    expect(filterJobs([jobs[1]], 'items')).toEqual([]);
  });

  it('matches only real table names and reports invalid patterns', () => {
    expect(matchTables([], 'users').matches).toEqual([]);
    expect(matchTables(['a', 'a1', 'a2'], '^a[0-9]$').matches).toEqual(['a1', 'a2']);
    expect(matchTables(['a'], '[').error).toBeTruthy();
    expect(matchTables(['a'], '').matches).toEqual([]);
  });
});

describe('backup queries', () => {
  it('reads old string queries, keeps all operators, and removes one without changing siblings', () => {
    const query = readQuery(JSON.stringify(row.query))!;
    const rows = queryRows(query);
    expect(rows.map((item) => item.operator)).toEqual(['eq', 'gte', 'lt']);
    expect(removeFilter(query, rows[1])).toEqual({ items: { sku: '001', count: { $lt: 9 } } });
    expect(query).toEqual(row.query);
  });

  it('preserves booleans and string identifiers while adding ranges to multiple tables', () => {
    const original = { items: { _id: '01', active: true, a: null, count: { $lt: 5 } } };
    const next = addFilter(original, ['items', 'archive'], 'count', 'gte', '2');
    expect(next.items).toEqual({ ...original.items, count: { $lt: 5, $gte: 2 } });
    expect(next.archive).toEqual({ count: { $gte: 2 } });
    expect(addFilter(next, ['items'], '_id2', 'eq', 'true').items._id2).toBe(true);
    expect(addFilter({}, ['items'], '_id', 'eq', '001').items._id).toBe('001');
    expect(addFilter({}, ['items'], 'key', 'eq', '').items.key).toBe('');
    expect(() => addFilter(original, ['items'], 'count', 'eq', '4')).toThrow();
  });

  it('keeps padded codes and long scalar identifiers intact in new conditions', () => {
    const filter = (value: string) => addFilter({}, ['items'], 'sku', 'eq', value).items.sku;
    expect(filter('0023')).toBe('0023');
    expect(filter('1000000000000000111')).toBe('1000000000000000111');
    expect(filter('0')).toBe(0);
    expect(filter('-2.75')).toBe(-2.75);
    expect(addFilter({}, ['items'], 'code', 'in', '001, 002').items.code).toEqual({
      $in: ['001', '002'],
    });
    expect(() => addFilter({}, ['items'], 'code', 'in', ' ')).toThrow();
    expect(() => addFilter({}, ['items'], 'code', 'nin', '001, ,002')).toThrow();
    expect(addFilter({}, ['items'], 'code', 'in', '[""]').items.code).toEqual({ $in: [''] });
  });

  it('serializes lists and relative dates as structured values', () => {
    expect(addFilter({}, ['items'], 'date', 'dateRange', '7')).toEqual({
      items: { date: { type: 'daily', startOffset: -7, endOffset: 0 } },
    });
    expect(addFilter({}, ['items'], 'sku', 'in', '["001","002"]').items.sku).toEqual({
      $in: ['001', '002'],
    });
    expect(addFilter({}, ['items'], 'sku', 'nin', '1,2').items.sku).toEqual({ $nin: [1, 2] });
  });

  it('distinguishes invalid stored queries from an empty filter', () => {
    expect(readQuery(null)).toEqual({});
    expect(readQuery('bad')).toBeUndefined();
    expect(readQuery('{"table":1}')).toBeUndefined();
    expect(readQuery('[]')).toBeUndefined();
  });
});
