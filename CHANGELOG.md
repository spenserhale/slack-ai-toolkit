# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-01

### Added

- `@slack-toolkit/sdk`, with no runtime dependencies and no Node APIs.
- Request verification and signing: `verifySlackSignature`, `signSlackRequest`.
- Request parsing: `parseSlackRequest`, with `botUserId`, `stripMention`, `threadTs`, `isFromBot`, and `isEventType`.
- Web API client: `SlackClient`, with typed wrappers, `call`, `paginate`, and `files.uploadV2`.
- A circuit breaker for each Web API method, with a brief retry for reads after a 5xx, and `SlackCircuitOpenError`.
- `respond` and `postWebhook`.
- Mrkdwn helpers, Block Kit builders, `LIMITS`, and `truncate`.
- Example Cloudflare Worker in `examples/worker`.
- Releases as a compiled tarball on GitHub, installable with `bun add`.

[unreleased]: https://github.com/spenserhale/slack-ai-toolkit/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/spenserhale/slack-ai-toolkit/releases/tag/v0.1.0
