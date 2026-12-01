import type { EventEnvelope } from "./events.js";
import { isRecord, parseJsonObject } from "./http.js";
import type { InteractionPayload, SlashCommand } from "./interactions.js";
import { isFreshTimestamp, verifySlackSignature } from "./signature.js";

/**
 * Input for `parseSlackRequest`.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export interface ParseSlackRequestOptions {
  signingSecret: string;
  /** Clock in epoch milliseconds. Defaults to `Date.now`. */
  now?: () => number;
  /** Largest allowed gap between the request's timestamp and now, in seconds. Defaults to 300. */
  toleranceSeconds?: number;
}

/**
 * Why a request was rejected.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export type InvalidReason = "missing_headers" | "stale_timestamp" | "bad_signature" | "bad_body";

/**
 * Slack's retry headers.
 * @see https://docs.slack.dev/apis/events-api#retries
 */
export interface SlackRetry {
  /** `x-slack-retry-num`: 1, 2, or 3. */
  num: number;
  /** `x-slack-retry-reason`, such as `http_timeout`. */
  reason: string | null;
}

/**
 * A decoded request body, discriminated by `kind`.
 * @see https://docs.slack.dev/apis/events-api
 */
export type SlackRequestBody =
  | { kind: "url_verification"; challenge: string }
  | { kind: "event"; envelope: EventEnvelope }
  | {
      kind: "app_rate_limited";
      team_id: string;
      api_app_id: string;
      minute_rate_limited: number;
    }
  | { kind: "interaction"; payload: InteractionPayload }
  | { kind: "command"; command: SlashCommand }
  | { kind: "invalid"; reason: InvalidReason };

/**
 * The result of `parseSlackRequest`. `retry` is null on the first delivery.
 * @see https://docs.slack.dev/apis/events-api#retries
 */
export type SlackRequest = SlackRequestBody & { retry: SlackRetry | null };

/**
 * Verify a request from Slack, then decode it. Reads the body once, and decodes nothing until the
 * signature is valid.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export async function parseSlackRequest(
  request: Request,
  options: ParseSlackRequestOptions,
): Promise<SlackRequest> {
  return { ...(await verifyAndDecode(request, options)), retry: readRetry(request.headers) };
}

async function verifyAndDecode(
  request: Request,
  options: ParseSlackRequestOptions,
): Promise<SlackRequestBody> {
  const timestamp = request.headers.get("x-slack-request-timestamp");
  const signature = request.headers.get("x-slack-signature");
  if (!timestamp || !signature) return invalid("missing_headers");

  // One clock reading, so the two checks below cannot disagree.
  const currentTime = (options.now ?? Date.now)();
  const now = () => currentTime;
  if (!isFreshTimestamp(timestamp, now, options.toleranceSeconds)) {
    return invalid("stale_timestamp");
  }

  // workerd logs a warning when `request.text()` reads a form-encoded body. A blob has no such check.
  const body = await (await request.blob()).text();
  const isVerified = await verifySlackSignature({ ...options, timestamp, signature, body, now });
  if (!isVerified) return invalid("bad_signature");

  return decodeBody(body, request.headers.get("content-type")) ?? invalid("bad_body");
}

function decodeBody(body: string, contentType: string | null): SlackRequestBody | undefined {
  switch (contentType?.split(";")[0]?.trim().toLowerCase()) {
    case "application/json":
      return decodeJson(body);
    case "application/x-www-form-urlencoded":
      return decodeForm(body);
    default:
      return undefined;
  }
}

function decodeJson(body: string): SlackRequestBody | undefined {
  const json = parseJsonObject(body);
  switch (json?.type) {
    case "url_verification":
      return typeof json.challenge === "string"
        ? { kind: "url_verification", challenge: json.challenge }
        : undefined;
    case "event_callback":
      return isEventEnvelope(json) ? { kind: "event", envelope: json } : undefined;
    case "app_rate_limited":
      return typeof json.team_id === "string" &&
        typeof json.api_app_id === "string" &&
        typeof json.minute_rate_limited === "number"
        ? {
            kind: "app_rate_limited",
            team_id: json.team_id,
            api_app_id: json.api_app_id,
            minute_rate_limited: json.minute_rate_limited,
          }
        : undefined;
    default:
      return undefined;
  }
}

function decodeForm(body: string): SlackRequestBody | undefined {
  const form = new URLSearchParams(body);
  const payloadText = form.get("payload");
  if (payloadText !== null) {
    const payload = parseJsonObject(payloadText);
    return payload !== undefined && isInteractionPayload(payload)
      ? { kind: "interaction", payload }
      : undefined;
  }
  const fields: Record<string, string> = Object.fromEntries(form);
  return isSlashCommand(fields) ? { kind: "command", command: fields } : undefined;
}

// Slack has signed these bodies, so the guards check only what is needed to tell them apart.

function isEventEnvelope(json: object): json is EventEnvelope {
  return (
    "event_id" in json &&
    typeof json.event_id === "string" &&
    "event" in json &&
    isRecord(json.event) &&
    typeof json.event.type === "string"
  );
}

function isInteractionPayload(json: object): json is InteractionPayload {
  switch ("type" in json ? json.type : undefined) {
    case "block_actions":
      return "actions" in json && Array.isArray(json.actions);
    case "view_submission":
    case "view_closed":
      return "view" in json && isRecord(json.view);
    case "shortcut":
    case "message_action":
      return "callback_id" in json && typeof json.callback_id === "string";
    default:
      return false;
  }
}

function isSlashCommand(fields: object): fields is SlashCommand {
  return "command" in fields && fields.command !== "";
}

function invalid(reason: InvalidReason): SlackRequestBody {
  return { kind: "invalid", reason };
}

function readRetry(headers: Headers): SlackRetry | null {
  const num = headers.get("x-slack-retry-num");
  if (num === null || !/^\d+$/.test(num)) return null;
  return { num: Number(num), reason: headers.get("x-slack-retry-reason") };
}
