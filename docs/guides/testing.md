---
title: Testing
description: Read before adding or changing a test, a fixture, or the test configuration.
---

## Purpose

Read this guide when you add or change tests.

## Policy

- Every test runs twice, in Node and in workerd. Use only APIs both have: no `node:*`, no filesystem. Read files with `import.meta.glob` and `?raw`.
- Import test utilities from `vite-plus/test`, not `vitest`.
- Tests never touch the network. Inject `fakeFetch` from `packages/sdk/tests/helpers/fake-fetch.ts`. An unscripted request fails the test.
- Never wait in real time. Inject `sleep` and `now`. A timeout test may use a `timeoutMs` of a few milliseconds.
- Copy fixtures from Slack's docs and name the page in a comment. Do not write payloads from memory.
- Take each Block Kit limit from Slack's docs, and write the number in the test instead of reading it from `LIMITS`.
- Anything that can fail with a secret in hand (token, webhook URL, upload URL) needs a test that the secret is absent from the error.

## Implementation notes

- `vite.config.ts` defines the `node` and `workerd` projects. `@cloudflare/vitest-plugin` works under vite-plus, and the root `package.json` needs `"type": "module"` for that.
- The workerd test pool may use Node compatibility for its own runner, so passing there does not prove the SDK is Node-free. The compiler settings, `source-guard.test.ts`, and the example Worker's dry run prove that.

## Related docs

- [Web API client](../specs/web-api-client.md)
- [0002: Use Web standard APIs only, with no runtime dependencies](../decisions/0002-use-web-standard-apis-only.md)
