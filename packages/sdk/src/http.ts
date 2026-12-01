import { ErrorCode, SlackError } from "./errors.js";

/**
 * The part of the `fetch` signature this SDK uses. `globalThis.fetch` satisfies it.
 * @see https://docs.slack.dev/apis/web-api#basics
 */
export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>;

/** Any body `fetch` accepts. Not named `BodyInit`, which Node's typings lack. */
export type RequestBody = NonNullable<RequestInit["body"]>;

/** Default request timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 10_000;

/** `globalThis.fetch`, looked up per call and invoked unbound: workerd rejects any other `this`. */
export const defaultFetch: FetchFunction = (url, init) => globalThis.fetch(url, init);

export interface PostRequest {
  /** Name used in error messages, such as `chat.postMessage`. */
  operation: string;
  url: string;
  headers: Record<string, string>;
  body: RequestBody;
  fetch: FetchFunction;
  timeoutMs: number;
  /** Strings to strip from any error text. */
  secrets: readonly string[];
}

export interface PostResponse {
  status: number;
  ok: boolean;
  /** How long Slack asked callers to wait. */
  retryAfterSeconds: number | undefined;
  text: string;
  /** The body as a JSON object, when it is one. */
  json: Record<string, unknown> | undefined;
}

/**
 * Send one POST and read the whole body, with a single timeout covering both.
 *
 * Redirects are not followed, so a request carrying a secret cannot leave the host it was sent to.
 */
export async function post(request: PostRequest): Promise<PostResponse> {
  const signal = AbortSignal.timeout(request.timeoutMs);
  try {
    const response = await request.fetch(request.url, {
      method: "POST",
      headers: request.headers,
      body: request.body,
      redirect: "manual",
      signal,
    });
    const text = await response.text();
    const json = parseJsonObject(text);
    return {
      status: response.status,
      ok: response.ok,
      retryAfterSeconds:
        parseSeconds(response.headers.get("retry-after")) ?? parseSeconds(json?.retry_after),
      text,
      json,
    };
  } catch (error) {
    if (signal.aborted) {
      throw new SlackError({
        code: ErrorCode.E_TIMEOUT,
        message: `${request.operation} timed out after ${request.timeoutMs}ms`,
        method: request.operation,
      });
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new SlackError({
      code: ErrorCode.E_NETWORK,
      message: `${request.operation} network error: ${redact(detail, request.secrets)}`,
      method: request.operation,
    });
  }
}

/** Replace every occurrence of each secret. */
export function redact(text: string, secrets: readonly string[]): string {
  return secrets.reduce((redacted, secret) => redacted.replaceAll(secret, "[redacted]"), text);
}

/** Parse JSON into a plain object, or return undefined for anything else. */
export function parseJsonObject(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Slack sends `Retry-After` as whole seconds. A fraction is rounded up, never down. */
function parseSeconds(value: unknown): number | undefined {
  const isNumeric =
    typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value.trim()));
  const seconds = isNumeric ? Math.ceil(Number(value)) : -1;
  return seconds >= 0 && Number.isSafeInteger(seconds) ? seconds : undefined;
}
