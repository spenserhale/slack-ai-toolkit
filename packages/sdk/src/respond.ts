import type { Block } from "./blocks.js";
import { ErrorCode, SlackApiError, SlackError } from "./errors.js";
import { DEFAULT_TIMEOUT_MS, type FetchFunction, defaultFetch, post } from "./http.js";

const HOOKS_URL_PREFIX = "https://hooks.slack.com/";

/**
 * A message for an incoming webhook.
 * @see https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks
 */
export interface WebhookMessage {
  text?: string;
  blocks?: Block[];
  attachments?: unknown[];
  thread_ts?: string;
  mrkdwn?: boolean;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
}

/**
 * A message for a `response_url`.
 * @see https://docs.slack.dev/interactivity/handling-user-interaction#message_responses
 */
export interface ResponseMessage extends WebhookMessage {
  response_type?: "in_channel" | "ephemeral";
  replace_original?: boolean;
  delete_original?: boolean;
}

/**
 * Options for `respond` and `postWebhook`.
 * @see https://docs.slack.dev/interactivity/handling-user-interaction#message_responses
 */
export interface HookOptions {
  fetch?: FetchFunction;
  /** Request timeout in milliseconds. Defaults to 10 seconds. */
  timeoutMs?: number;
}

/**
 * Post to the `response_url` of an interaction or slash command.
 * @see https://docs.slack.dev/interactivity/handling-user-interaction#message_responses
 */
export async function respond(
  responseUrl: string,
  message: ResponseMessage,
  options: HookOptions = {},
): Promise<void> {
  await postToHook("response_url", responseUrl, message, options);
}

/**
 * Post to an incoming webhook.
 * @see https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks
 */
export async function postWebhook(
  webhookUrl: string,
  message: WebhookMessage,
  options: HookOptions = {},
): Promise<void> {
  await postToHook("incoming webhook", webhookUrl, message, options);
}

async function postToHook(
  operation: string,
  url: string,
  message: WebhookMessage,
  options: HookOptions,
): Promise<void> {
  // The URL is itself a credential, so it never goes into an error.
  if (!url.startsWith(HOOKS_URL_PREFIX)) {
    throw new SlackError({
      code: ErrorCode.E_VALIDATION,
      message: `${operation} must start with ${HOOKS_URL_PREFIX}`,
      method: operation,
    });
  }

  const response = await post({
    operation,
    url,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(message),
    fetch: options.fetch ?? defaultFetch,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    secrets: [url, url.slice(HOOKS_URL_PREFIX.length - 1)],
  });

  // Webhooks answer with plain text such as `no_text`. A response_url can answer in JSON, and can
  // report a failure with HTTP 200.
  const { json } = response;
  if (response.ok && json?.ok !== false) return;

  const slackError = typeof json?.error === "string" ? json.error : response.text.trim();
  const { status, retryAfterSeconds } = response;
  if (/^[a-z][a-z0-9_]*$/.test(slackError)) {
    throw new SlackApiError({ slackError, method: operation, status, retryAfterSeconds });
  }
  throw new SlackError({
    code: status === 429 ? ErrorCode.E_RATE_LIMIT : ErrorCode.E_API,
    message: `${operation} failed (HTTP ${status})`,
    method: operation,
    status,
    retryAfterSeconds,
  });
}
