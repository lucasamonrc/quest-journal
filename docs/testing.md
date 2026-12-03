# Testing

The tests follow the testing trophy: most confidence comes from integration tests, and the
other layers stay thin.

| Layer       | Where                                   | Command                 |
| ----------- | --------------------------------------- | ----------------------- |
| Integration | [test/integration](../test/integration) | `pnpm test:integration` |
| Unit        | [test/unit](../test/unit)               | `pnpm test:unit`        |
| E2E (smoke) | [e2e](../e2e)                           | `pnpm test:e2e`         |

1. **Integration (the bulk).** Runs inside `workerd` via `@cloudflare/vitest-plugin`
   against a real local D1 with migrations applied. Call the API through
   `exports.default.fetch(...)`, then assert on the status, the body, and the resulting
   database state. Every route and the rollover job get coverage here. The test entry
   [test/integration/worker.ts](../test/integration/worker.ts) leaves out the TanStack Start
   page handler.
2. **Unit (only where it pays off).** Pure logic with many edge cases, such as date math and
   fractional ordering. Don't unit-test route handlers or thin wrappers.
3. **E2E (smoke only).** A handful of happy-path Playwright checks. Locally they run against
   `cf dev`. To test a deployment, set `E2E_BASE_URL`. Behind Access, also set
   `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`. `e2e/a11y.spec.ts` runs axe (WCAG 2.2
   AA: contrast, names, target size) on this week and the shortcut help, in light, dark, and
   phone sizes. A new screen or dialog gets an axe check there.

Write the test with the change. A bug fix starts with a failing integration test.
