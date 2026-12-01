---
title: "Plan: tagged releases"
description: "Make v0.1.0 installable with one bun add, from a tarball on GitHub Releases."
status: in-progress
date: 2026-12-01
size: bounded
specs: []
---

## Intent

Another project needs to depend on a fixed version of the SDK. Success is a `v0.1.0` tag that `bun add` can install.

## Acceptance criteria

- Pushing a `v*` tag tests the code, builds the package, and publishes a GitHub Release with the tarball and its checksum.
- The tag and the version in `packages/sdk/package.json` must match, or the release fails.
- A project with stricter TypeScript settings than this one type-checks against the installed package.
- The installed package loads in Node, Bun, and a bundled Worker without `nodejs_compat`.

## Non-goals

Publishing to npm, and automatic version bumps.

## Design

`vp pack` compiles `packages/sdk/src` to one ES module with type declarations. `scripts/stage-release.ts` writes a manifest that points at it, and `bun pm pack` makes the tarball. Bun does not apply `exports` from `publishConfig`, so the manifest has to be staged. The repo's own manifest still exports TypeScript source, so a workspace or submodule consumer needs no build.

## Spec delta

None. The SDK's behavior does not change.

## Docs impact

- `README.md`: install from a release
- `AGENTS.md`: the source-export rule, the pack command, and the releases guide
- `docs/guides/releases.md`: created
- `CHANGELOG.md`: 0.1.0

## Decisions

- [0004: Release a compiled tarball on GitHub](../decisions/0004-release-a-compiled-tarball-on-github.md)

## Rulings

- [release] The tarball holds compiled JavaScript and type declarations, and no TypeScript source. The source map embeds the source. Cost if wrong: low, one entry in `files`.

## Deferred

- npm. `@slack-toolkit` has to be checked from a logged-in account first, and Spenser decides.
