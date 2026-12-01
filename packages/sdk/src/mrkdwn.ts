import { ErrorCode, SlackError } from "./errors.js";

/**
 * Escape the three characters Slack treats as control characters.
 * @see https://docs.slack.dev/messaging/formatting-message-text#escaping
 */
export function escapeMrkdwn(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * Mention a user by ID.
 * @see https://docs.slack.dev/messaging/formatting-message-text#mentioning-users
 */
export function userMention(id: string): string {
  return `<@${id}>`;
}

/**
 * Link to a channel by ID.
 * @see https://docs.slack.dev/messaging/formatting-message-text#linking-channels
 */
export function channelMention(id: string): string {
  return `<#${id}>`;
}

/**
 * Link text to a URL. The label is escaped, and `<`, `>`, and `|` in the URL are percent-encoded so
 * the URL cannot end the link early.
 * @see https://docs.slack.dev/messaging/formatting-message-text#linking-urls
 */
export function link(url: string, label: string): string {
  const safeUrl = url.replaceAll("<", "%3C").replaceAll(">", "%3E").replaceAll("|", "%7C");
  return `<${safeUrl}|${escapeMrkdwn(label)}>`;
}

/**
 * A date shown in the reader's time zone. `format` takes Slack's tokens, such as
 * `{date_short} at {time}`.
 * @see https://docs.slack.dev/messaging/formatting-message-text#date-formatting
 */
export function date(unixSeconds: number, format: string, fallback: string): string {
  if (!Number.isInteger(unixSeconds)) {
    throw new SlackError({
      code: ErrorCode.E_VALIDATION,
      message: `date: unixSeconds must be a whole number, got ${unixSeconds}`,
    });
  }
  return `<!date^${unixSeconds}^${escapeMrkdwn(format)}|${escapeMrkdwn(fallback)}>`;
}
