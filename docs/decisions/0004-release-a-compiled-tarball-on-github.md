---
title: "0004: Release a compiled tarball on GitHub"
description: A version tag publishes a compiled package to GitHub Releases. The repo itself keeps exporting TypeScript source.
status: proposed
date: 2026-12-01
decision-makers: "Claude Code (drafting agent), for Spenser Hale to accept"
---

## Context

Another project needs a fixed version it can install with Bun. The SDK lives in `packages/sdk`, and the package exports TypeScript source. Tested on 2026-12-01 from a scratch project, with Bun 1.4.4:

- With TypeScript source in `node_modules`, `tsc` applies the consumer's settings to it. `noPropertyAccessFromIndexSignature` failed with TS4111, and `skipLibCheck` does not cover `.ts` files.
- Node refuses to load it: `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`.
- Wrangler, Bun, and Vitest load it without trouble.

## Options considered

1. **Git dependency on the tag**: no build, but it installs the repo root, which is not the SDK.
2. **Tarball of the source**: no build, but fails as above.
3. **Compiled tarball on GitHub Releases**: installs with one `bun add <url>` and no registry account. Needs a build.
4. **npm**: the usual place, but the scope has to be claimed first.

## Decision

We will build with `vp pack`, pack with `bun pm pack`, and attach the tarball to a GitHub Release when a `v*` tag is pushed, because it installs anywhere with no registry. The repo keeps exporting source for workspace and submodule use.

## Consequences

- Consumers pin a URL. Upgrading means changing it, and version ranges do not work.
- The same tarball can go to npm later.
- The staged manifest is a second entry point to keep working, so CI builds and loads it on every push.

## Revisit when

The package is published to npm, or Bun applies `exports` from `publishConfig`.

## Links

- Plan: [Tagged releases](../plans/2026-12-01-tagged-releases.md)
- Guide: [Releases](../guides/releases.md)
