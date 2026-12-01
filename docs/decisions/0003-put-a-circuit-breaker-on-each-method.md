---
title: "0003: Put a circuit breaker on each method"
description: Each Web API method has an in-memory circuit breaker. Only rate-limited calls, and reads after a 5xx, are sent again.
status: accepted
date: 2026-12-01
decision-makers: "Spenser Hale"
---

## Context

Slack limits calls per method, per workspace, and per app, and says calls to other methods are not restricted. A 429 carries `Retry-After` in seconds. Slack documents no wait in the body.

A 5xx or a dropped connection does not say whether Slack did the work. Its docs for `internal_error` and `fatal_error` say some of the operation may have succeeded, so retrying `chat.postMessage` then can post twice.

## Options considered

1. **Retry only after a 429**: no call can post twice, but a read fails on a brief 5xx, every call keeps hitting a method Slack has already limited, and a 429 with no `Retry-After` is the caller's problem.
2. **A circuit breaker for the whole client**: simple, but one limited method blocks the rest, which Slack does not ask for.
3. **A circuit breaker for each method**: matches how Slack counts, and stops calls that would be refused.

## Decision

We will keep one in-memory circuit per method in each `SlackClient`.

- A rate limit opens it for as long as the `Retry-After` header says, else `retry_after` in the body, else 1 minute, then 5 minutes.
- Five failures in a row (5xx, network error, timeout) open it for the same 1 minute, then 5 minutes, unless Slack says how long.
- After the cool-down one call probes. A probe holds a 1-second lease instead of a lock, because a cancelled Worker request never reports back.
- A read waits 1 second, then 2, after a 5xx and tries again. Reads are an allowlist, `READ_METHODS`, so a method missing from it is not retried.
- A call waits in place only up to `maxWaitMs` (30 seconds) and `maxRetries` (2). Past either it throws with `retryAfterSeconds`, and the caller reschedules.

## Consequences

- No write can happen twice because of the SDK. `SlackCircuitOpenError` means the call was never sent, so it is safe to send later.
- The 1- and 5-minute cool-downs are longer than `maxWaitMs`, so by default those calls fail fast.
- State lives as long as the client. A client made for each request never benefits from what an earlier one learned.
- `chat.postMessage` is also limited per channel. One busy channel pauses posting to the others for that cool-down.
- A write after a 5xx still surfaces to the caller, who knows whether a duplicate matters.

## Revisit when

Pausing `chat.postMessage` across channels gets in someone's way, or callers need the state to outlive a client.

## Links

- Spec: [Web API client](../specs/web-api-client.md)
- Plan: [Slack SDK](../plans/2026-12-01-slack-sdk.md)
