---
title: Releases
description: Read before cutting a version or changing how the package is built and packed.
---

## Purpose

Read this guide when you release a version or change the build.

## Policy

- A release is a `v<version>` tag on `main`. The tag must match `version` in `packages/sdk/package.json`.
- Follow Semantic Versioning. Before 1.0.0 a breaking change bumps the minor version.
- Never move or reuse a published tag. Consumers pin the tarball's URL and hash. Fix a bad release with a new version.
- Ask Spenser before publishing to npm.

## Cutting a release

1. Set `version` in `packages/sdk/package.json`, and update the version in the README's install command.
2. In `CHANGELOG.md`, rename `[Unreleased]` to `[<version>] - <date>` and add an empty `[Unreleased]` above it.
3. Run the checks in `AGENTS.md`, then `bun run pack:sdk` and `bun run test:package`.
4. Commit as `chore(release): v<version>`, push `main`, and wait for CI.
5. `git tag -a v<version> -m v<version> && git push origin v<version>`.

`.github/workflows/release.yml` then tests, packs, and publishes the GitHub Release, with notes from the changelog.

## Implementation notes

- `bun run pack:sdk` compiles with `vp pack`, stages a manifest with `scripts/stage-release.ts`, and packs with `bun pm pack`. Everything lands in `dist/`.
- `bun run test:package` installs the tarball in an empty project and uses it from Node, Bun, and `tsc`.
- `vp pack` warns that TypeScript 7 has no stable API yet. The type declarations it writes are checked by `test:package`.

## Related docs

- [0004: Release a compiled tarball on GitHub](../decisions/0004-release-a-compiled-tarball-on-github.md)
