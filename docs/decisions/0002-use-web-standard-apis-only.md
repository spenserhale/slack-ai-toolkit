---
title: "0002: Use Web standard APIs only, with no runtime dependencies"
description: The SDK runs wherever the Web standard APIs exist, and ships no dependencies, including @slack/types.
status: accepted
date: 2026-12-01
decision-makers: "Spenser Hale"
---

## Context

The SDK has to run on Cloudflare Workers without `nodejs_compat`. On 2026-12-01 the official packages looked like this:

- `@slack/web-api` 8.5.0 needs Node 20+ and depends on `@slack/logger`, `@slack/types`, `@types/node`, `@types/retry`, `eventemitter3`, `p-queue`, `p-retry`, and `retry`.
- `@slack/bolt` 5.1.0 needs Node 20+ and depends on `express`, `raw-body`, `tsscmp`, and more.
- `@slack/types` 3.3.1 has no dependencies and imports nothing from Node. It does ship runtime code: `dist/message-metadata.js` defines the `EntityType` and `CustomFieldType` enums.

## Options considered

1. **The official packages with Node compatibility**: maintained by Slack, but every consumer needs a Node layer, and the Worker carries Express-era dependencies.
2. **Our own client plus `@slack/types`**: less typing work. `@slack/types` was allowed only if it shipped no runtime code, and it ships two enums.
3. **Our own client and our own types**: no dependencies at all. We write and maintain the types we use.

## Decision

We will write the client and the types ourselves and use only Web standard APIs, because `@slack/types` fails the no-runtime-code check and the rest need Node. The compiler enforces it (`"types": []`, `"lib": ["ES2023", "WebWorker"]`), and `packages/sdk/tests/source-guard.test.ts` scans the source.

## Consequences

- One codebase runs in Workers, Bun, and Node 20+.
- Types cover only what the SDK documents. Events, blocks, and elements have an untyped fallback, and any Web API method is reachable through `client.call`.
- When Slack changes a payload or a limit, someone has to update it here.

## Revisit when

`@slack/types` stops shipping runtime code, or Slack publishes a client that runs on Workers.

## Links

- Spec: [inbound requests](../specs/inbound-requests.md)
- Spec: [Web API client](../specs/web-api-client.md)
- Plan: [Slack SDK](../plans/2026-12-01-slack-sdk.md)
