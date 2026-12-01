---
title: "Inbound requests"
description: "Verify, parse, and inspect the requests Slack sends to an app."
status: current
---

## Intent

An app must prove a request came from Slack before it trusts any of it, then find out what kind of request it is. This feature does both in one call and leaves the ack, the queue, and dedupe to the caller.

## Behavior

- `verifySlackSignature` compares HMAC-SHA256 over `v0:{timestamp}:{body}` with `crypto.subtle.verify`.
- A timestamp more than 300 seconds from `now` in either direction is rejected. `toleranceSeconds` changes the window.
- A malformed timestamp or signature is rejected before any crypto runs.
- An empty signing secret throws `E_CONFIG`. Some runtimes accept an empty HMAC key, which would let anyone sign a request.
- `parseSlackRequest` checks headers, then timestamp, then signature, and decodes the body only after all three pass. It reads the body once.
- The result's `kind` is `url_verification`, `event`, `app_rate_limited`, `interaction`, `command`, or `invalid`.
- `invalid` carries `missing_headers`, `stale_timestamp`, `bad_signature`, or `bad_body`.
- Every result carries `retry`, which is null unless Slack sent `x-slack-retry-num`.
- Events without a type in `SlackEventMap` pass through as `UnknownEvent`. `isEventType` narrows the rest.
- `botUserId` reads the authorization whose `is_bot` is true.
- `stripMention` with a user ID removes every mention of that user. Without one it removes a single leading mention. Both trim the result.

## Acceptance criteria

- Slack's documented example verifies, and a changed body, wrong secret, or stale or future timestamp does not (`packages/sdk/tests/signature.test.ts`).
- Each request kind parses from a fixture taken from Slack's docs (`packages/sdk/tests/parse.test.ts`).
- A bad signature returns before any JSON parsing (`packages/sdk/tests/parse.test.ts`).
- Mention helpers find the bot's user ID, strip its mention, and pick the thread (`packages/sdk/tests/events.test.ts`).

## Non-goals

- Interaction types other than `block_actions`, `view_submission`, `view_closed`, `shortcut`, and `message_action`. They parse as `bad_body`, so `payload.type` stays an exhaustive union.
- Slack's unsigned `ssl_check` probe for publicly distributed slash commands. It parses as `missing_headers`.
- Dedupe storage.

## Constraints

- Slack needs an ack within 3 seconds, and retries an unacked event up to 3 times.

## Decisions

- [0002: Use Web standard APIs only, with no runtime dependencies](../decisions/0002-use-web-standard-apis-only.md)
