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
