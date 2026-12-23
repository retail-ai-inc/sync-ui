# Sync UI verification and release notes

## Local checks

Follow the [setup and browser test instructions](../README.md) in a clean checkout. The browser suite uses a production build and intercepted requests. It covers payloads, redirects, permissions, polling and failure recovery. It can run without database credentials or cloud access.

For API integration, use disposable instances of Sync and the engines under test. Start with an empty metadata database and a test administrator. Keep task workers and scheduled exports stopped. Use loopback connections, synthetic records and test-only credentials. Keep database passwords, Google credentials, tokens and request bodies out of test logs.

| Area | Checks against the Sync HTTP API |
| --- | --- |
| Accounts | Try an incorrect password, sign in, change a password, and verify that the last administrator cannot be removed. |
| Configuration | Save and reload a replication value. Start without OAuth configuration, upload a dummy Google web configuration, then disable it and reload. Verify the saved client ID and switch state. |
| PostgreSQL, MySQL, MariaDB and MongoDB | Probe both connections, select a table or collection, inspect its schema, save, stop, reopen with masked passwords and repeat the probes. Check that edited mappings keep fields outside the editor. |
| Redis | Create a whole-database task without requiring a table or a schema. |
| MySQL and MongoDB backups | Select fields and a filter, save a workflow, pause it, and confirm that manual execution is disabled. Edit the destination with masked credentials and verify that the field list, filters and paused status survive. Resume only with scheduling disabled. |

The local integration pass on 2026-12-23 used the Sync HTTP router with temporary SQLite metadata, PostgreSQL 16, Redis 7, MySQL 8.0, MariaDB 10.11 and MongoDB 8.0. The router ran without replication workers or a backup scheduler. The harness blocked Google token exchange and manual exports. Replication throughput, restore correctness and cloud delivery require their own environments.

## Staging checks before release

- **Google sign-in** — Use a staging client with the registered callback URI and a test user. Sign in from the console, verify the account after the callback, then sign out. Test cancellation and password sign-in as well. Keep an administrator session available for recovery.
- **GCS export** — Use a dedicated staging bucket prefix and a small synthetic dataset. Run a workflow once. Compare its reported status with the object, verify the selected fields and filtered rows, and clean up the test workflow and objects under the staging retention policy.

## Release and maintenance

- Match the deployed UI against the version selected by the Sync build. Compare the served `index.html` and the hashes of the assets under `dist/` with the expected release. A server built with an older bundled archive can continue serving an earlier UI after a branch update.
- The release workflow installs the application with `yarn install --frozen-lockfile`. The browser suite has a separate lockfile. Use `npm --prefix tests/browser ci` and the [Chromium setup instructions](../README.md#chromium-regression-tests) before running it locally or in a test job.
- `npm run deploy` uses `gh-pages`, and `npm run serve` uses `umi-serve`. The Umi OpenAPI plugin loads `swagger-ui-dist` for its development page. `config/oneapi.json` and the remote example schema are still configured. Retire the commands and plugin together with their dependencies if they are no longer used.
- Confirm external use of `mockbk/` and `types/cache/` before deleting fixtures or request recordings. Keep tooling upgrades and generated data changes separate from functional fixes.
- The Sync router currently needs `?provider=google` on configuration requests. Keep the query parameter until the path-only endpoint is supported on every deployed version. The sign-in page reads the public configuration before authentication. Verify that the server returns a masked secret.
- The existing Google callback accepts an authorization code. Before requiring a one-time OAuth `state` value, confirm how staging and production handle sign-in across origins and browser tabs. Coordinate this change with the owners of the callback URL.
