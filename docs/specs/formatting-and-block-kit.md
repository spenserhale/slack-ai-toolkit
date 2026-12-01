---
title: "Formatting and Block Kit"
description: "Escape and format mrkdwn, and build blocks that are checked against Slack's limits."
status: current
---

## Intent

Slack's `invalid_blocks` error does not say which field is wrong. The builders check first and name the field.

## Behavior

- `escapeMrkdwn` escapes `&`, `<`, and `>`.
- `link` escapes its label and percent-encodes `<`, `>`, and `|` in the URL. `date` escapes its format and fallback.
- Builders have Slack's own names and return plain objects. Where Slack wants a text object they also take a string.
- A value over a limit in `LIMITS`, or an empty required text, throws `E_VALIDATION` naming the field. The message holds the length, never the text.
- `messageBlocks` and `viewBlocks` check block counts (50 and 100).
- `truncate` cuts to a limit, ends in "…", and never splits a surrogate pair.

## Acceptance criteria

- Every limit passes at its value and throws one above it (`packages/sdk/tests/builders.test.ts`).
- Formatting matches Slack's documented examples (`packages/sdk/tests/mrkdwn.test.ts`).

## Non-goals

- JSX or a DSL.
- Blocks and elements other than the ones listed in the README. Pass those as plain objects.
- Checking that `action_id` and `block_id` values are unique.

## Constraints

- Lengths are UTF-16 units, which are never fewer than the characters Slack counts. Emoji-heavy text can throw a little early, and never too late.
- Limits were read from Slack's docs on 2026-12-01.

## Decisions

- [0002: Use Web standard APIs only, with no runtime dependencies](../decisions/0002-use-web-standard-apis-only.md)
