const assert = require('node:assert/strict');
const { before, after, beforeEach, afterEach, test } = require('node:test');
const { chromium } = require('playwright-core');
const { openConsole } = require('./fixture.cjs');

const data = (obj) => ({ success: true, data: obj });
const conn = {
  host: 'db01.test',
  port: '3306',
  database: 'orders',
  user: 'service',
  password: '********',
};
const task = {
  id: 100,
  taskName: 'Existing sync',
  sourceType: 'mysql',
  sourceConn: conn,
  targetConn: { ...conn, host: 'db02.test' },
  status: 'Stopped',
  enable: false,
  retention_window: '6h',
  mappings: [
    {
      sourceSchema: 'main',
      tables: [
        {
          sourceTable: 'orders',
          targetTable: 'orders2',
          advancedSettings: { syncIndexes: true, maxRetries: 5 },
          fieldSecurity: [{ field: 'data.secret', securityType: 'masked' }],
        },
      ],
    },
    { targetSchema: 'secondary', tables: [{ sourceTable: 'others', targetTable: 'others' }] },
  ],
};
const job = {
  id: 10,
  name: 'Existing export',
  status: 'enabled',
  format: 'json',
  sourceType: 'mongodb',
  database: {
    url: 'mongo.test:27017',
    username: 'user',
    password: '********',
    database: 'test',
    tables: ['orders'],
    fields: { orders: ['id'] },
  },
  destination: { gcsPath: 'gs://test-only/path', fileNamePattern: 'daily', other: 'keep' },
  schedule: '1 2 * * *',
  compressionType: 'gzip',
  query: { orders: { number: { $gt: 1, $lt: 7 }, id: '0003' } },
  lastRunStatus: 'failed',
  lastRunTime: '2026-10-01 14:05:01',
  lastBackupTime: '2026-09-01 14:05:01',
};
const allJobs = [
  job,
  {
    ...job,
    id: 11,
    name: 'Another job',
    lastRunStatus: 'completed',
    tableSelectionMode: 'regex',
    regexPattern: '^user',
    database: { ...job.database, tables: ['users'] },
  },
];
const config = {
  clientId: 'testclient',
  clientSecret: '********',
  redirectUri: 'http://sync-ui.test/auth/google/callback',
  enabled: true,
};
const settings = {
  verifyIntervalSeconds: 10,
  verifyRepair: false,
  lagAlertSeconds: 0.5,
  batchMaxEvents: 10,
  batchMaxBytes: 150,
  mongoNoTransaction: true,
  queueMaxEvents: 0,
  queueMaxBytes: 0,
  snapshotQueueMaxEvents: 2,
  flushIntervalMs: 100,
  copyBatchRows: 3000,
  mongoStreamAwaitMs: 90,
  mongoWholeDocuments: false,
  recopyOnUnusablePosition: true,
  redisBufferMaxBytes: 0,
};

let browser;
let fixture;
let page;
let dialog;
let mocks;

before(async () => {
  browser = await chromium.launch({ headless: true });
});
after(async () => {
  await browser?.close();
});

beforeEach(async () => {
  mocks = {};
  defaults();
  fixture = await openConsole(browser, mocks);
  page = fixture.page;
  dialog = page.getByRole('dialog').first();
});
afterEach(async () => {
  await fixture?.close();
  fixture = undefined;
});

const go = (route) => fixture.go(route);
const byText = (value, root = page) => root.getByText(value, { exact: true }).first();
const expectText = (value, root = page) => byText(value, root).waitFor();
const button = (name, root = page) => root.getByRole('button', { name }).first();
const tab = (name) => page.getByRole('tab').filter({ hasText: name }).first().click();
const next = () => dialog.locator('.ant-modal-footer .ant-btn-primary').last().click();
const requests = (key) => fixture.calls.filter((call) => call.key === key);
const last = (key) => requests(key).at(-1);
const field = (suffix) => dialog.locator('input[id$="' + suffix + '"]:visible').first();
const seed = async (value) => page.evaluate((v) => localStorage.setItem('accessToken', v), value);
const openEditor = async (route, label) => {
  await go(route);
  await button(label).click();
  await dialog.waitFor();
};
const defaults = () => {
  mocks['GET /api/sync'] = data([task]);
  mocks['GET /api/backup'] = data(allJobs);
  mocks['POST /api/test-connection'] = data({
    tables: ['orders', 'users', 'archive', 'users_2024', 'items'],
  });
  mocks['POST /api/tables/schema'] = data({
    fields: [
      { name: 'id', type: 'string' },
      { name: 'data.secret', type: 'String' },
      { name: 'data.nested.validate', type: 'bool' },
    ],
  });
  for (const key of [
    'PUT /api/sync/100',
    'POST /api/sync',
    'PUT /api/backup/10',
    'PUT /api/backup/11',
    'POST /api/backup',
    'PUT /api/oauth/google/config',
    'PUT /api/users/access',
    'POST /api/logout',
    'PUT /api/updateAdminPassword',
  ])
    mocks[key] = data({ msg: 'ok' });
  mocks['GET /api/oauth/google/config'] = data(config);
  mocks['GET /api/settings'] = {
    ...data(settings),
    overridden: {
      verifyIntervalSeconds: 'SYNC_VERIFY_INTERVAL',
      mongoNoTransaction: 'SYNC_MONGO_NO_TRANSACTION',
    },
  };
  mocks['PUT /api/settings'] = (c) => data(c.body);
  mocks['POST /api/login'] = { status: 'ok', accessToken: 'sample-token' };
  mocks['POST /api/login/google/callback'] = { status: 'ok', accessToken: 'google-token' };
  mocks['GET /api/currentUser'] = data({ name: 'Audit Admin', userId: 'u1', access: 'admin' });
};

test('password sign-in preserves a local return URL', async () => {
  await go('/user/login?redirect=%2Fbackup%3Fview%3Dtest');
  await expectText('Login with Google');
  await page.getByPlaceholder('Your username').fill('user');
  await page.getByPlaceholder('Your password').fill('placeholder-only');
  await button('Login').click();
  await expectText(job.name);
  assert.match(page.url(), /\/backup\?view=test$/);
  assert.equal(last('GET /api/backup').auth, 'Bearer sample-token');
});

test('editing a sync task keeps both mappings and probes only the requested schema', async () => {
  await go('/Sync');
  await expectText(task.taskName);
  await button('Edit task').click();
  await expectText('Edit sync task');
  await next();
  await page.locator('input[value="db01.test"]').first().waitFor();
  await button('Test Connection', dialog).click();
  await expectText('Source DB connection successful');
  await next();
  await page.locator('input[value="db02.test"]').first().waitFor();
  await next();
  await expectText('Replicate the whole database');
  assert.equal(requests('POST /api/test-connection').length, 3);
  assert.deepEqual(
    requests('POST /api/test-connection').map((x) => x.body.role),
    ['source', 'source', 'target'],
  );
  assert(
    requests('POST /api/test-connection').every(
      (x) => x.body.taskId === '100' && x.body.password === '********',
    ),
  );
  assert.equal(requests('POST /api/tables/schema').length, 0);
  await tab('Schema');
  await expectText('nested.validate');
  assert.equal(last('POST /api/tables/schema').body.taskId, '100');
  assert.equal(requests('POST /api/tables/schema').length, 1);
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('PUT /api/sync/100').body;
  assert.equal(body.mappings[0].tables[0].targetTable, 'orders2');
  assert.equal(body.mappings[0].tables[0].advancedSettings.maxRetries, 5);
  assert.deepEqual(body.mappings[1], task.mappings[1]);
  assert.equal(body.enable, false);
  assert.equal(body.retention_window, '6h');
  assert.equal(body.securityEnabled, true);
  assert.equal(body.sourceConn.host, 'db01.test');
  assert.equal(body.targetConn.host, 'db02.test');
});

test('renaming a sync task keeps multiple targets for the same source table', async () => {
  const first = {
    sourceSchema: 'main',
    tables: [
      { sourceTable: 'orders', targetTable: 'orders_archive' },
      { sourceTable: 'users', targetTable: 'users' },
      task.mappings[0].tables[0],
    ],
  };
  mocks['GET /api/sync'] = data([{ ...task, mappings: [first], securityEnabled: true }]);
  await openEditor('/Sync', 'Edit task');
  await field('taskName').fill('Renamed task');
  await next();
  await field('sourceConn_host').waitFor();
  await next();
  await field('targetConn_host').waitFor();
  await next();
  await expectText('Multiple targets for orders');
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('PUT /api/sync/100').body;
  assert.equal(body.taskName, 'Renamed task');
  assert.equal(body.securityEnabled, true);
  assert.deepEqual(body.mappings, [first]);
});

test('editing a backup preserves its field selection, destination and range operators', async () => {
  await go('/backup');
  await expectText(job.name);
  await button('Edit workflow').click();
  await expectText('Edit backup workflow');
  await next();
  await page.locator('input[value="mongo.test"]').first().waitFor();
  await next();
  await expectText('Table Selection Mode');
  await tab('Field Selection');
  await expectText('data.secret');
  assert.equal(requests('POST /api/tables/schema').length, 1);
  assert.equal(last('POST /api/tables/schema').body.backupId, '10');
  assert.equal(last('POST /api/test-connection').body.backupId, '10');
  await tab('Query Builder');
  await expectText('0003');
  await tab('Target Location');
  await page.locator('input[value="gs://test-only/path"]').first().waitFor();
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('PUT /api/backup/10').body;
  assert.deepEqual(body.database, job.database);
  assert.deepEqual(body.query, job.query);
  assert.deepEqual(body.destination, job.destination);
  assert.equal(body.compressionType, 'gzip');
  assert.equal(body.name, job.name);
  assert.equal(body.sourceType, 'mongodb');
});

test('editing sampled fields preserves saved columns absent from the schema', async () => {
  const fields = { orders: ['id', 'legacy'] };
  mocks['GET /api/backup'] = data([{ ...job, database: { ...job.database, fields } }]);
  await openEditor('/backup', 'Edit workflow');
  await next();
  await field('host').waitFor();
  await next();
  await tab('Field Selection');
  await expectText('Absent from this schema');
  const row = (name) =>
    dialog.getByRole('row').filter({ has: page.getByText(name, { exact: true }) });
  assert(await row('legacy').getByRole('checkbox').isChecked());
  await row('data.secret').getByRole('checkbox').check();
  await tab('Target Location');
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const sent = last('PUT /api/backup/10').body.database.fields.orders;
  assert.deepEqual(sent.sort(), ['data.secret', 'id', 'legacy']);
});

test('a new filter applies to all current regular-expression matches', async () => {
  await go('/backup');
  await expectText(job.name);
  await page.getByRole('button', { name: 'Edit workflow' }).nth(1).click();
  await next();
  await expectText('Host');
  await next();
  await expectText('Table Selection Mode');
  await expectText('users_2024');
  await tab('Field Selection');
  await expectText('data.secret');
  await tab('Query Builder');
  await page.getByPlaceholder('Field Name', { exact: true }).fill('count');
  await page.getByPlaceholder('Value', { exact: true }).fill('42');
  await button('Add condition').click();
  await tab('Target Location');
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('PUT /api/backup/11').body;
  assert.deepEqual(body.database.tables, ['users', 'users_2024']);
  assert.equal(body.regexPattern, '^user');
  assert.equal(body.query.users.count, 42);
  assert.equal(body.query.users_2024.count, 42);
});

test('saving replication settings makes one request and includes explicit false values', async () => {
  await go('/settings/replication');
  await expectText('Replication settings');
  const input = page.locator('#verifyIntervalSeconds');
  await input.waitFor();
  assert.equal(await input.inputValue(), '10');
  await input.fill('37');
  assert.equal(await input.evaluate((e) => document.activeElement === e), true);
  await page.locator('#recopyOnUnusablePosition').click();
  await button('Save').click();
  await expectText('Saved. A task reads these when it next starts.');
  assert.equal(requests('PUT /api/settings').length, 1);
  assert.deepEqual(last('PUT /api/settings').body, {
    ...settings,
    verifyIntervalSeconds: 37,
    recopyOnUnusablePosition: false,
  });
});

test('Google settings preserve a masked secret and accept a local JSON upload', async () => {
  await go('/settings/auth');
  await expectText('testclient');
  const toggle = page.getByRole('switch').first();
  assert.equal(await toggle.getAttribute('aria-checked'), 'true');
  await toggle.click();
  await button('Save Settings').click();
  await expectText('Settings saved successfully');
  assert.deepEqual(last('PUT /api/oauth/google/config').body, { ...config, enabled: false });
  await expectText('testclient');
  await page.locator('input[type=file]').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        web: {
          client_id: 'id',
          client_secret: 'placeholder-oauth-secret',
          redirect_uris: ['https://sync.test/callback'],
        },
      }),
    ),
  });
  await expectText('test.json');
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/oauth/google/config' &&
      response.request().method() === 'PUT',
  );
  await button('Save Settings').click();
  await saved;
  assert.equal(last('PUT /api/oauth/google/config').body.clientSecret, 'placeholder-oauth-secret');
  assert.equal(requests('PUT /api/oauth/google/config').length, 2);
});

test('guests cannot change sync, backup or site settings', async () => {
  mocks['GET /api/currentUser'] = data({ name: 'Guest User', userId: 'u2', access: 'guest' });
  await go('/backup');
  await expectText(job.name);
  for (const name of ['New workflow', 'Pause workflow', 'Edit workflow', 'Run workflow'])
    assert(await button(name).isDisabled(), name);
  await go('/Sync');
  await expectText(task.taskName);
  assert(await button('New task').isDisabled());
  await go('/settings/replication');
  await expectText('Replication settings');
  assert(await button('Save').isDisabled());
  await go('/settings/auth');
  await expectText('testclient');
  assert(await button('Save Settings').isDisabled());
});

test('the Google callback exchanges a code once before loading the profile', async () => {
  await go('/auth/google/callback?code=example');
  await expectText(task.taskName);
  assert.equal(requests('POST /api/login/google/callback').length, 1);
  assert.equal(last('GET /api/currentUser').auth, 'Bearer google-token');
});

test('a manual run survives refreshing a filtered task list', async () => {
  let runs = 0;
  mocks['POST /api/backup/execute/10'] = { success: true, taskId: 'opaque/one' };
  mocks['GET /api/backup/status/opaque%2Fone'] = () => ({
    status: ++runs === 1 ? 'pending' : 'completed',
  });
  await go('/backup');
  await expectText(job.name);
  await button('Run workflow').click();
  await button('OK').click();
  await expectText('Running');
  const search = page.locator('.job-list-container input').first();
  await search.fill('Existing');
  await button('Refresh').click();
  await expectText('Data refreshed successfully');
  assert((await byText('Another job').count()) === 0);
  await expectText('Running');
  await expectText('Backup Workflow completed');
  assert.equal(runs, 2);
  assert.equal(await search.inputValue(), 'Existing');
  assert.equal(await byText('Another job').count(), 0);
});

const positionFields = [
  'mysql_position_path',
  'redis_position_path',
  'mongodb_resume_token_path',
  'pg_position_path',
];

test('the task editor leaves position storage to Sync for every engine', async () => {
  await openEditor('/Sync', 'New task');
  await field('taskName').fill('Copy orders');
  for (const engine of ['mysql', 'mariadb', 'mongodb', 'redis', 'postgresql']) {
    const selector = dialog.locator('.ant-select:visible').first();
    await selector.click();
    await page
      .locator('.ant-select-item-option:visible')
      .getByText(engine, { exact: true })
      .click();
    await selector.locator('.ant-select-selection-item').filter({ hasText: engine }).waitFor();
    if (engine === 'postgresql') await field('pg_plugin').waitFor();
    for (const key of positionFields) {
      assert.equal(await field(key).count(), 0, engine + ' should not ask for ' + key);
    }
  }
  await next();
  for (const role of ['source', 'target']) {
    await field(role + 'Conn_host').fill(role + '.test');
    await field(role + 'Conn_port').fill('5432');
    await field(role + 'Conn_database').fill('orders');
    await next();
  }
  await dialog.getByRole('switch', { name: 'Replicate the whole database' }).click();
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('POST /api/sync').body;
  assert.equal(body.sourceType, 'postgresql');
  assert.equal(body.pg_replication_slot, 'sync_slot');
  assert.equal(body.pg_plugin, 'pgoutput');
  assert.equal(body.pg_publication_names, 'mypub');
  for (const key of positionFields) assert.equal(key in body, false, key);
});

test('creating a whole-database sync does not require a list of tables', async () => {
  mocks['POST /api/test-connection'] = data({ tables: null });
  await openEditor('/Sync', 'New task');
  await field('taskName').fill('Copy DB');
  await next();
  for (const role of ['source', 'target']) {
    await field(role + 'Conn_host').fill(role + '.test');
    await field(role + 'Conn_port').fill('3306');
    await field(role + 'Conn_database').fill('app');
    await next();
  }
  await expectText('Replicate the whole database');
  await page.getByRole('switch', { name: 'Replicate the whole database' }).click();
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('POST /api/sync').body;
  assert.deepEqual(body.mappings, [{ tables: [] }]);
  assert.equal(body.taskName, 'Copy DB');
  for (const key of positionFields) assert.equal(key in body, false, key);
  assert.equal(body.sourceType, 'mysql');
  assert.equal(body.status, 'Running');
  assert.equal(body.enable, true);
  assert.equal(body.sourceConn.host, 'source.test');
  assert.equal(body.targetConn.host, 'target.test');
  assert.equal(requests('POST /api/tables/schema').length, 0);
});

test('creating a MySQL backup uses its defaults and validates the destination', async () => {
  await openEditor('/backup', 'New workflow');
  await field('name').fill('Backup DB');
  await dialog.locator('.ant-select:visible').first().click();
  await page
    .locator('.ant-select-item-option:visible')
    .filter({ hasText: 'MySQL' })
    .first()
    .click();
  await next();
  await field('host').fill('backup.test');
  assert.equal(await field('port').inputValue(), '3306');
  await field('database').fill('app');
  await next();
  await expectText('Table Selection Mode');
  await byText('orders', dialog).click();
  await button('Select >').click();
  await tab('Field Selection');
  await expectText('data.secret');
  await tab('Query Builder');
  const operator = dialog.getByRole('combobox', { name: 'Operator', exact: true });
  await operator.press('ArrowDown');
  const dropdown = page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
    .filter({ hasText: 'dateRange' });
  await dropdown.waitFor();
  // The opening animation briefly scales the list to zero, so read it without a visibility filter.
  assert.deepEqual(await dropdown.locator('.ant-select-item-option-content').allTextContents(), [
    '=',
    'dateRange',
  ]);
  await page.keyboard.press('Escape');
  await page.getByPlaceholder('Field Name', { exact: true }).fill('sku');
  await page.getByPlaceholder('Value', { exact: true }).fill('0003');
  await button('Add condition').click();
  await expectText('0003');
  await next();
  await expectText('Please enter GCS path');
  assert(!last('POST /api/backup'));
  await field('gcsPath').fill('gs://testing/bucket');
  await field('fileNamePattern').fill('daily');
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const body = last('POST /api/backup').body;
  assert.equal(body.sourceType, 'mysql');
  assert.equal(body.format, 'csv');
  assert.deepEqual(body.query, { orders: { sku: '0003' } });
  assert.equal(body.database.url, 'backup.test:3306');
  assert.deepEqual(body.database.tables, ['orders']);
  assert.equal(body.destination.fileNamePattern, 'daily');
  assert.equal(body.schedule, '0 2 * * *');
});

test('unavailable settings cannot be saved, and reload shows current server values', async () => {
  const fail = { status: 503, json: { success: false } };
  mocks['GET /api/settings'] = fail;
  await go('/settings/replication');
  await page.locator('.ant-alert-error').first().waitFor();
  assert.equal(await button('Save').count(), 0);
  mocks['GET /api/settings'] = data(settings);
  await button('Reload').click();
  const input = page.locator('#verifyIntervalSeconds');
  await input.fill('21');
  mocks['GET /api/settings'] = data({ ...settings, verifyIntervalSeconds: 46 });
  await button('Reload').click();
  await page.waitForFunction(
    () => document.querySelector('#verifyIntervalSeconds')?.value === '46',
  );
  assert.equal(requests('PUT /api/settings').length, 0);
  mocks['GET /api/oauth/google/config'] = fail;
  await go('/settings/auth');
  await button('Retry').waitFor();
  assert.equal(await button('Save Settings').count(), 0);
  mocks['GET /api/oauth/google/config'] = data(config);
  await button('Retry').click();
  await expectText('testclient');
});

test('retrying a failed schema probe keeps saved field selections', async () => {
  const ok = mocks['POST /api/tables/schema'];
  mocks['POST /api/tables/schema'] = { status: 500, json: { success: false } };
  await openEditor('/backup', 'Edit workflow');
  await next();
  await expectText('Host');
  await next();
  await expectText('Table Selection Mode');
  await tab('Field Selection');
  await expectText('Could not load fields. Saved selections have been kept.');
  mocks['POST /api/tables/schema'] = ok;
  await button('Retry').click();
  await expectText('data.secret');
  assert.equal(requests('POST /api/tables/schema').length, 2);
  await tab('Target Location');
  await next();
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(last('PUT /api/backup/10').body.database.fields, { orders: ['id'] });
});

test('a partial role update across two pages retries only the failed user', async () => {
  mocks['GET /api/users'] = (c) => {
    const page = Number(c.url.searchParams.get('current'));
    return {
      success: true,
      data: [{ name: 'User ' + page, userId: 'user-' + page, access: 'guest', status: 'active' }],
      total: 6,
    };
  };
  await go('/Sync');
  await byText('Audit Admin').locator('..').hover();
  await byText('User Management').click();
  const update = async (i) => {
    await expectText('User ' + i);
    await dialog.locator('.ant-table-tbody input[type=checkbox]').first().check();
    await dialog.locator('.ant-table-tbody .ant-select-selector').first().click();
    await page
      .locator('.ant-select-item-option:visible')
      .filter({ hasText: 'admin' })
      .first()
      .click();
  };
  await update(1);
  await dialog.locator('.ant-pagination-item-2').click();
  await update(2);
  let failed = true;
  mocks['PUT /api/users/access'] = (c) =>
    failed && c.body.userId === 'user-2' ? { success: false } : data({});
  await button('Apply').click();
  await page
    .getByText(/\(1\/2\)/)
    .first()
    .waitFor();
  failed = false;
  await button('Apply').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(
    requests('PUT /api/users/access').map((x) => x.body),
    ['user-1', 'user-2', 'user-2'].map((userId) => ({ userId, access: 'admin' })),
  );
});

test('native and Umi requests clear an expired session and retain the return path', async () => {
  await go('/Sync');
  await expectText(task.taskName);
  await seed('expired');
  mocks['GET /api/backup'] = { status: 401, json: { success: false } };
  await go('/backup?tab=1#history');
  await expectText('Login with Google');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/backup?tab=1#history');
  assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
  await seed('expired2');
  mocks['GET /api/currentUser'] = { status: 401, json: { success: false } };
  await go('/Sync?retry=2');
  await expectText('Login with Google');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/Sync?retry=2');
  assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
});

test('sign-out clears local credentials when the server is unavailable', async () => {
  await go('/Sync');
  await expectText(task.taskName);
  await seed('stale');
  mocks['POST /api/logout'] = { status: 503, json: { success: false } };
  await byText('Audit Admin').locator('..').hover();
  await byText('Logout').click();
  await expectText('Login with Google');
  assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
});

test('a disabled backup workflow cannot be run manually', async () => {
  mocks['GET /api/backup'] = data([{ ...job, status: 'disabled' }]);
  await go('/backup');
  await expectText(job.name);
  await expectText('Paused');
  assert(await button('Run workflow').isDisabled());
});

test('password change surfaces backend error detail without a generic status toast', async () => {
  mocks['PUT /api/updateAdminPassword'] = {
    status: 400,
    json: { success: false, errorCode: '400', errorMessage: 'Old password is incorrect' },
  };
  await go('/Sync');
  await expectText(task.taskName);
  await byText('Audit Admin').locator('..').hover();
  await byText('Change Password').click();
  await dialog.waitFor();
  await dialog.locator('#oldPassword').fill('wrong-pass');
  await dialog.locator('#newPassword').fill('NewPass123!');
  await dialog.locator('#confirmPassword').fill('NewPass123!');
  await dialog.locator('.ant-modal-footer .ant-btn-primary').click();
  await expectText('Old password is incorrect');
  assert.equal(await page.getByText('Response status: 400').count(), 0);
});

test('deleting the last administrator surfaces the backend rejection reason', async () => {
  mocks['GET /api/users'] = {
    success: true,
    data: [{ name: 'Audit Admin', userId: 'u1', access: 'admin', status: 'active' }],
    total: 1,
  };
  mocks['DELETE /api/users'] = {
    success: false,
    message: 'The last administrator cannot be removed',
  };
  await go('/Sync');
  await expectText(task.taskName);
  await byText('Audit Admin').locator('..').hover();
  await byText('User Management').click();
  await dialog.waitFor();
  await button('Delete', dialog).click();
  await button('Yes').click();
  await expectText('The last administrator cannot be removed');
});

test('a missing OAuth configuration keeps password sign-in available and allows first setup', async () => {
  mocks['GET /api/oauth/google/config'] = {
    success: false,
    error: 'No specified OAuth configuration found',
  };
  await go('/user/login');
  await page.getByPlaceholder('Your password').waitFor();
  assert.equal(await button('Login with Google').count(), 0);
  await go('/settings/auth');
  const toggle = page.getByRole('switch').first();
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await toggle.click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expectText('invalid.json');
  await button('Save Settings').click();
  await page.locator('.ant-message-error').first().waitFor();
  assert.equal(requests('PUT /api/oauth/google/config').length, 0);
});

test('an unreadable legacy backup query cannot be silently replaced with an empty filter', async () => {
  mocks['GET /api/backup'] = data([{ ...job, query: '{"orders":' }]);
  await openEditor('/backup', 'Edit workflow');
  await next();
  await field('host').waitFor();
  await next();
  await expectText(
    'The stored query could not be read. Saving is disabled to preserve the original filters.',
  );
  await tab('Target Location');
  await next();
  await dialog.waitFor();
  assert.equal(requests('PUT /api/backup/10').length, 0);
});

test('a failed sync schema probe can be retried and the successful response is reused', async () => {
  const schema = mocks['POST /api/tables/schema'];
  mocks['POST /api/tables/schema'] = { status: 503, json: { success: false } };
  await openEditor('/Sync', 'Edit task');
  await next();
  await field('sourceConn_host').waitFor();
  await next();
  await field('targetConn_host').waitFor();
  await next();
  await tab('Schema');
  await expectText('Failed to fetch table fields');
  mocks['POST /api/tables/schema'] = schema;
  await button('Retry', dialog).click();
  await expectText('nested.validate');
  await tab('Advanced');
  await dialog.getByRole('switch', { name: 'Sync Indexes' }).click();
  await tab('Query');
  await page.getByPlaceholder('Field Name', { exact: true }).fill('code');
  await page.getByPlaceholder('Value', { exact: true }).fill('001');
  await button('Add condition').click();
  await tab('Schema');
  await expectText('nested.validate');
  assert.equal(requests('POST /api/tables/schema').length, 2);
  await next();
  await dialog.waitFor({ state: 'hidden' });
  const table = last('PUT /api/sync/100').body.mappings[0].tables[0];
  assert.equal(table.advancedSettings.maxRetries, 5);
  assert.equal(table.advancedSettings.syncIndexes, false);
  assert.deepEqual(table.countQuery.conditions, [
    { table: 'orders', field: 'code', operator: '=', value: '001' },
  ]);
});
