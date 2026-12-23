const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const origin = 'http://sync-ui.test';
const dist = path.resolve(process.env.SYNC_UI_DIST || path.join(__dirname, '../../dist'));

// Intercept the entire origin, including the initial HTML request. These tests
// must never send a login, configuration or task operation to a real API.
async function openConsole(browser, mocks) {
  const index = path.join(dist, 'index.html');
  assert.ok(
    fs.existsSync(index),
    'Build the console with npm run build before running browser tests.',
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  const calls = [];
  const errors = [];
  const output = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (entry) => output.push(entry.text()));

  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      const key = request.method() + ' ' + url.pathname;
      const call = {
        key,
        url,
        body: request.postDataJSON(),
        auth: request.headers().authorization,
      };
      calls.push(call);
      const handler = mocks[key];
      if (!handler) {
        errors.push('Unexpected request ' + key);
        return route.fulfill({ status: 404, json: { success: false } });
      }
      const response = typeof handler === 'function' ? await handler(call) : handler;
      return route.fulfill(response.json ? response : { json: response });
    }
    const file = path.join(dist, url.pathname);
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return route.fulfill({ path: index });
    }
    return route.fulfill({ path: file });
  });

  return {
    page,
    calls,
    go: (route) => page.goto(origin + route),
    async close() {
      await context.close();
      assert.deepEqual(errors, []);
      assert.ok(!output.join('').includes('placeholder-oauth-secret'), 'OAuth secret was logged');
    },
  };
}

module.exports = { openConsole };
