---
title: "Web API client"
description: "Call Slack's Web API, response URLs, and incoming webhooks with one error family."
status: current
---

## Intent

A typed client for the methods a conversational app needs, with an untyped `call` for the rest.

## Behavior

- `call` POSTs with a bearer token. Methods in `JSON_METHODS` get a JSON body, and every other method gets a form, which all methods accept. Nested values in a form are JSON-encoded, and null and undefined are dropped.
- The wrappers send exactly what the caller passed and set no defaults.
- `ok: false` throws `SlackApiError` with Slack's `error`, the method, the HTTP status, scopes, and `response_metadata`.
- Each request, including reading its body, times out after `timeoutMs` (default 10 seconds).
- Redirects are not followed.
- `paginate` yields pages until `next_cursor` is empty, null, or missing.
- `files.uploadV2` gets an upload URL, posts the bytes there without the bot token, then completes the upload.
- `respond` and `postWebhook` refuse any URL that does not start with `https://hooks.slack.com/`. They send once and never retry.
- No error carries the bot token, a webhook URL, an upload URL, or a `cause`.

### Circuit breaker

- Each client keeps one circuit per method, in memory.
- A rate limit is HTTP 429, or `ok: false` with `ratelimited` or `rate_limited`. It opens the circuit for `Retry-After` seconds, else the body's `retry_after`, else 1 minute, then 5 minutes while no healthy answer comes between.
- A failure is a 5xx, `ok: false` with `internal_error`, `fatal_error`, or `service_unavailable`, a network error, or a timeout. Five in a row open the circuit, for the wait Slack sends or the same 1 minute, then 5 minutes.
- Anything else, including a refusal such as `not_in_channel`, is healthy.
- While a circuit is open its calls are not sent. After the cool-down one call probes: a healthy answer closes the circuit, and a probe with no answer is replaced after 1 second.
- A rate-limited call is sent again after its wait. A method in `READ_METHODS` is also sent again after a 5xx or its equivalent, after the wait Slack sends or 1 second, then 2. Nothing else is sent again.
- A call waits at most `maxRetries` times (default 2), each for at most `maxWaitMs` (default 30 seconds). Past either, a call that was sent throws its own error, and one that was not throws `SlackCircuitOpenError`. Rate limits and open circuits carry `retryAfterSeconds`.

### Error codes

| Slack `error`                                                                      | `code`         |
| ---------------------------------------------------------------------------------- | -------------- |
| `invalid_auth`, `not_authed`, `token_revoked`, `account_inactive`, `missing_scope` | `E_AUTH`       |
| `ratelimited`, `rate_limited`, or HTTP 429                                         | `E_RATE_LIMIT` |
| `channel_not_found`, `user_not_found`, `message_not_found`                         | `E_NOT_FOUND`  |
| everything else                                                                    | `E_API`        |

## Acceptance criteria

- Encoding, error mapping, timeouts, pagination, uploads, and token secrecy (`packages/sdk/tests/client.test.ts`).
- Rate limits, cool-downs, probes, and which calls are sent again (`packages/sdk/tests/circuit.test.ts`).
- Host checks and hook errors (`packages/sdk/tests/respond.test.ts`).

## Non-goals

- OAuth, token rotation, and more than one token per client.
- Uploading more than one file per `files.uploadV2` call.
- Sharing circuits between clients, or keeping them after a client is gone.
- GovSlack hosts for `respond` and `postWebhook`.

## Constraints

- Slack's docs describe only the `Retry-After` header. `retry_after` in the body is read in case it is sent.
- `JSON_METHODS` was checked against each method's docs page on 2026-12-01.

## Decisions

- [0002: Use Web standard APIs only, with no runtime dependencies](../decisions/0002-use-web-standard-apis-only.md)
- [0003: Put a circuit breaker on each method](../decisions/0003-put-a-circuit-breaker-on-each-method.md)
