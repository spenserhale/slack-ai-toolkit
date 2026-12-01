# AGENTS.md

## Purpose

`@slack-toolkit/sdk` is a small TypeScript SDK for Slack apps that uses only Web standard APIs, so it runs in Cloudflare Workers, Bun, and Node 20+. CLI and MCP packages come later in the same repo.

## Hard rules

These keep the package Node-free. The compiler and `packages/sdk/tests/source-guard.test.ts` enforce most of them.

- No runtime dependencies. `@slack/types` is out too, because it ships runtime enums (`docs/decisions/0002-use-web-standard-apis-only.md`).
- No `node:*`, `Buffer`, `process`, `require`, or `Bun.*` under `packages/sdk/src`.
- Do not widen `"types": []` or `"lib": ["ES2023", "WebWorker"]` in `packages/sdk/tsconfig.json`.
- The SDK reads no env vars and no files. Secrets are arguments.
- Every request goes through the injectable `fetch`, every time check through the injectable clock.
- The SDK never logs. Slack payloads can hold personal data.
- No secret (token, webhook URL, upload URL) in any error. No `cause` on errors.
- Never send a write again after a 5xx, network error, or timeout. Waits and retries go through the circuit breaker (`docs/decisions/0003-put-a-circuit-breaker-on-each-method.md`).
- Erasable TypeScript only: no enums, namespaces, or constructor parameter properties.
- In the repo, export TypeScript source with no build step; only a release is compiled (`docs/decisions/0004-release-a-compiled-tarball-on-github.md`). Source consumers type-check it under their own settings, so do not name globals that only one set of typings has (such as `BodyInit`).
- Import with `.js` specifiers.
- Every export has a one-line JSDoc summary and an `@see` link to its Slack doc page. Take limits and payloads from that page, not from memory.

Ask Spenser before publishing to npm. Before any publish, check that the `@slack-toolkit` npm scope is free.

## Quick start

```bash
bun install
bun run typecheck      # SDK, tests, and example Worker
bun run lint           # oxlint
bun run check          # format check and lint; add --fix to format
bun run test           # both runs
bun run test:node
bun run test:workerd
bun run build:example  # wrangler deploy --dry-run, no nodejs_compat
bun run pack:sdk       # the release tarball, in dist/
bun run test:package   # install and use that tarball
```

## Repo layout

- `packages/sdk/src`: the SDK. `signature` and `parse` (inbound), `client`, `circuit`, `methods`, and `respond` (outbound, over `http`), `events`, `interactions`, and `blocks` (types), `builders` and `limits`, `mrkdwn`, `errors`.
- `packages/sdk/tests`: tests, fixtures from Slack's docs, and `helpers/fake-fetch.ts`.
- `examples/worker`: the README's Worker.
- `scripts`: packing a release and testing the tarball.

## Documentation

Durable project knowledge lives in `docs/` as Markdown with `title` and `description` frontmatter and no body H1 (Starlight-compatible). Before changing a feature's behavior, read its spec and the decisions that touch it.

| Kind                                   | Path                               | Rule                                                                        |
| -------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| Specs: what each feature does now      | `docs/specs/<feature>.md`          | Change in the same commit as the behavior; never ahead of the code          |
| Decisions: why                         | `docs/decisions/NNNN-<title>.md`   | New record for every strong decision; supersede, never rewrite              |
| Plans: one change, designed and tasked | `docs/plans/YYYY-MM-DD-<topic>.md` | Write and commit before the code                                            |
| Product                                | `docs/product/vision.md`           | Read before scoping a change                                                |
| Guides                                 | `docs/guides/<topic>.md`           | See Progressive disclosure                                                  |
| Changelog                              | `CHANGELOG.md`                     | Add an `## [Unreleased]` line in the same commit as any user-visible change |

Templates: `_template.md` in `docs/specs/`, `docs/decisions/`, and `docs/plans/`. A decision is strong when it is hard to reverse, adds a dependency or a pattern others will copy, changes a public interface or data model, touches security or privacy, or departs from an accepted decision (or changes something a spec states that the change did not set out to change). Smaller calls go in the plan's `## Rulings`. Never deviate silently from a spec or an accepted decision: ask first; only when no human is in the loop, write the superseding record and call it out in the pull request.

## Progressive disclosure

Before editing, check whether the task touches one of these areas and read the guide first:

- Testing: `docs/guides/testing.md`
- Releases, versioning, and the build: `docs/guides/releases.md`

## Coding standards

1. **YAGNI**: Don't build it until you need it
2. **DRY**: Extract patterns after second duplication, not before
3. **Fail Fast**: Explicit errors beat silent failures
4. **Simple First**: Write the obvious solution, optimize only if needed
5. **Delete Aggressively**: Less code = fewer bugs
6. **Semantic Naming**: Always name variables, parameters, and API endpoints with verbose, self-documenting names that optimize for comprehension by both humans and LLMs, not brevity (e.g., `wait_until_obs_is_saved=true` vs `wait=true`)

## Commits

A change starts with its plan, committed before any code together with the decision records made while designing. After that, one commit is one complete change: the code, its tests, and every doc it changes (spec, guide, changelog line, decision record). Conventional Commits subject (`feat(scope): ...`); the body says why and names the docs it touched (`Spec:`, `Decision:`, `Plan:`).

## Done criteria

Before finishing any task:

- Run `bun run typecheck`, `bun run check`, `bun run test`, `bun run build:example`, and `bun run pack:sdk && bun run test:package`, and fix failures before declaring done
- Behavior changed: the spec, changelog, and any affected guide changed in the same commit
- A strong decision was made: its decision record exists
- If a check was skipped, say why; flag risky assumptions explicitly
