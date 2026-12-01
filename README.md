# Slack Toolkit

`@slack-toolkit/sdk` is a small TypeScript SDK for Slack apps. It uses only Web standard APIs and has no runtime dependencies, so it runs in Cloudflare Workers, Bun, and Node 20+.

It covers the Slack parts of an app: verify a request, parse it, call the Web API, answer a `response_url`, and build messages. You keep the fetch handler, the queue, the dedupe storage, and the routing.

## Install

The package is consumed as TypeScript source from a git submodule, with no build step:

```bash
git submodule add https://github.com/spenserhale/slack-ai-toolkit vendor/slack-ai-toolkit
```

Add the package to your workspace, then run `bun install`:

```jsonc
// package.json
{
  "workspaces": ["packages/*", "vendor/slack-ai-toolkit/packages/*"],
  "dependencies": { "@slack-toolkit/sdk": "workspace:*" },
}
```

## A Cloudflare Worker

This is [`examples/worker`](examples/worker). It verifies the request, answers `url_verification`, acks an `app_mention` right away, and replies in the thread from `ctx.waitUntil`. It needs no `nodejs_compat`.

```ts
import {
  type AppMentionEvent,
  SlackClient,
  botUserId,
  escapeMrkdwn,
  isEventType,
  isFromBot,
  parseSlackRequest,
  stripMention,
  threadTs,
} from "@slack-toolkit/sdk";

interface Env {
  SLACK_BOT_TOKEN: string;
  SLACK_SIGNING_SECRET: string;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const slack = await parseSlackRequest(request, { signingSecret: env.SLACK_SIGNING_SECRET });
    if (slack.kind === "invalid") return new Response(slack.reason, { status: 401 });
    if (slack.kind === "url_verification") return new Response(slack.challenge);

    if (slack.kind === "event" && isEventType(slack.envelope.event, "app_mention")) {
      const { event } = slack.envelope;
      // A real app first drops any slack.envelope.event_id it has already handled.
      if (!isFromBot(event) && event.subtype === undefined) {
        ctx.waitUntil(reply(env, event, stripMention(event.text, botUserId(slack.envelope))));
      }
    }
    return new Response(); // The ack. Slack needs it within 3 seconds.
  },
} satisfies ExportedHandler<Env>;

async function reply(env: Env, event: AppMentionEvent, question: string): Promise<void> {
  // waitUntil work is stopped after about 30 seconds, so keep waits well under that.
  const client = new SlackClient({ token: env.SLACK_BOT_TOKEN, maxWaitMs: 10_000 });
  await client.chat.postMessage({
    channel: event.channel,
    thread_ts: threadTs(event),
    text: `You said: ${escapeMrkdwn(question)}`,
  });
}
```

The same SDK code runs in Bun and Node 20+. Only the handler around it changes. How the source loads differs by runtime:

| Runtime            | Runs the TypeScript source                                                    |
| ------------------ | ----------------------------------------------------------------------------- |
| Cloudflare Workers | Yes, Wrangler bundles it                                                      |
| Bun                | Yes                                                                           |
| Node 20+           | Through a bundler, or compiled with `tsc -p packages/sdk/tsconfig.build.json` |

## Ack within 3 seconds, and dedupe

Slack waits 3 seconds for a 2xx response. Without one it sends the event again, up to 3 times, with `x-slack-retry-num` and `x-slack-retry-reason` headers. Work that takes longer than the ack belongs in `ctx.waitUntil`, a queue, or a Durable Object.

A slow ack can mean you get an event you already handled. Store `envelope.event_id` (in a Durable Object, KV, or D1) and skip any you have seen. `parseSlackRequest` returns the retry headers as `retry`.

## What is in it

| Area              | Exports                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verification      | `verifySlackSignature`, `signSlackRequest`                                                                                                                        |
| Parsing           | `parseSlackRequest`, `botUserId`, `stripMention`, `threadTs`, `isFromBot`, `isEventType`                                                                          |
| Web API           | `SlackClient`: `call`, `paginate`, and `chat`, `reactions`, `conversations`, `users`, `auth`, `views`, `files`                                                    |
| Messages to a URL | `respond`, `postWebhook`                                                                                                                                          |
| Errors            | `SlackError`, `SlackApiError`, `SlackCircuitOpenError`, `isSlackError`, `ErrorCode`                                                                               |
| Formatting        | `escapeMrkdwn`, `userMention`, `channelMention`, `link`, `date`                                                                                                   |
| Block Kit         | `section`, `context`, `actions`, `divider`, `header`, `input`, `button`, `static_select`, `plain_text_input`, `messageBlocks`, `viewBlocks`, `LIMITS`, `truncate` |

A few things to know:

- Use `isEventType(event, "app_mention")` to narrow an event. Comparing `event.type` is not enough, because unknown events also have a string `type`.
- Every error has a `code` such as `E_AUTH` or `E_RATE_LIMIT`. `SlackApiError` adds Slack's own `slackError`.
- Builders throw `E_VALIDATION` when a value is over Slack's limit. Use `truncate(text, LIMITS.sectionText)` to cut text instead.
- The SDK never logs, and no error carries a token or webhook URL.

## Rate limits and failures

Each Web API method has its own circuit breaker:

| Slack answers                           | The client                                                                                    |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| A rate limit                            | Pauses the method for `Retry-After` (or `retry_after` in the body), then sends the call again |
| A rate limit that does not say how long | Pauses the method for 1 minute, then 5 minutes                                                |
| A 5xx on a read                         | Waits 1 second, then 2, and tries again                                                       |
| A 5xx on a write, or a network error    | Throws. Slack may have done the work, and a retry could post twice                            |
| Five failures in a row on one method    | Pauses the method for 1 minute, then 5 minutes                                                |

After a pause, one call goes through to find out whether Slack has recovered.

- A call waits in place for up to `maxWaitMs` (30 seconds), at most `maxRetries` times (2). Past either it throws with `retryAfterSeconds`, so you can reschedule it with a queue or a Durable Object alarm. `maxRetries: 0` never waits.
- `SlackCircuitOpenError` means the call was never sent. Sending it later is safe, even for a write.
- Cloudflare stops `ctx.waitUntil` work about 30 seconds after the response. Set `maxWaitMs` well below that there, as the Worker above does, or hand the work to a queue.
- The circuits live in the client. Keep one client, for example as a Durable Object field, so calls share what it learns.

## Why not the official packages

They are built for Node. On 2026-12-01:

- `@slack/web-api` 8.5.0 needs Node 20+ and has these runtime dependencies: `@slack/logger`, `@slack/types`, `@types/node`, `@types/retry`, `eventemitter3`, `p-queue`, `p-retry`, and `retry`.
- `@slack/bolt` 5.1.0 needs Node 20+ and builds on `express`.
- `@slack/types` 3.3.1 imports nothing from Node but ships runtime code, two enums in `dist/message-metadata.js`. This SDK has its own types instead.

## Development

```bash
bun install
bun run typecheck
bun run lint
bun run check          # format check and lint; add --fix to format
bun run test           # Node, then workerd
bun run build:example  # wrangler deploy --dry-run
```

The tests run once in Node and once inside workerd with `@cloudflare/vitest-plugin`. Both runs work under vite-plus, so plain Vitest is not needed. Working on the repo needs Node 22.18 or newer, which is what vite-plus supports.

Rules for changing the code are in [`AGENTS.md`](AGENTS.md), and design docs are in [`docs/`](docs/index.md).

## License

MIT
