/**
 * Error codes shared with the SendGrid toolkit, so callers can handle both the same way.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export const ErrorCode = {
  E_AUTH: "E_AUTH",
  E_RATE_LIMIT: "E_RATE_LIMIT",
  E_TIMEOUT: "E_TIMEOUT",
  E_NETWORK: "E_NETWORK",
  E_API: "E_API",
  E_PARSE: "E_PARSE",
  E_VALIDATION: "E_VALIDATION",
  E_CONFIG: "E_CONFIG",
  E_NOT_FOUND: "E_NOT_FOUND",
} as const;

/**
 * One of the `ErrorCode` values.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Constructor input for `SlackError`.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export interface SlackErrorInit {
  code: ErrorCode;
  message: string;
  /** Web API method name, or the name of the operation that failed. */
  method?: string | undefined;
  /** HTTP status, when a response arrived. */
  status?: number | undefined;
  /** Seconds to wait before trying again. */
  retryAfterSeconds?: number | undefined;
}

/**
 * Base class for every error this SDK throws.
 *
 * It never carries a `cause`: runtimes put request URLs and header values in fetch errors, and
 * those can hold the bot token or a webhook URL.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export class SlackError extends Error {
  readonly code: ErrorCode;
  readonly method: string | undefined;
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(init: SlackErrorInit) {
    super(init.message);
    this.name = "SlackError";
    this.code = init.code;
    this.method = init.method;
    this.status = init.status;
    this.retryAfterSeconds = init.retryAfterSeconds;
  }

  /** Plain, JSON-safe form of the error. */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      method: this.method,
      status: this.status,
      retryAfterSeconds: this.retryAfterSeconds,
    };
  }
}

/**
 * Constructor input for `SlackApiError`.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export interface SlackApiErrorInit {
  slackError: string;
  method: string;
  status: number;
  needed?: string | undefined;
  provided?: string | undefined;
  messages?: string[] | undefined;
  warnings?: string[] | undefined;
  retryAfterSeconds?: number | undefined;
}

/**
 * Thrown when Slack answers with an error string, such as `ok: false` with `not_in_channel`.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export class SlackApiError extends SlackError {
  /** Slack's raw `error` string. */
  readonly slackError: string;
  /** Scopes Slack says the call needs. Sent with `missing_scope`. */
  readonly needed: string | undefined;
  /** Scopes the token has. Sent with `missing_scope`. */
  readonly provided: string | undefined;
  /** `response_metadata.messages`. */
  readonly messages: string[];
  /** `response_metadata.warnings`. */
  readonly warnings: string[];

  constructor(init: SlackApiErrorInit) {
    super({
      code: codeForSlackError(init.slackError, init.status),
      message: `${init.method} failed: ${init.slackError} (HTTP ${init.status})`,
      method: init.method,
      status: init.status,
      retryAfterSeconds: init.retryAfterSeconds,
    });
    this.name = "SlackApiError";
    this.slackError = init.slackError;
    this.needed = init.needed;
    this.provided = init.provided;
    this.messages = init.messages ?? [];
    this.warnings = init.warnings ?? [];
  }

  override toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      slackError: this.slackError,
      needed: this.needed,
      provided: this.provided,
      messages: this.messages,
      warnings: this.warnings,
    };
  }
}

/**
 * Constructor input for `SlackCircuitOpenError`.
 * @see https://docs.slack.dev/apis/web-api/rate-limits#headers
 */
export interface SlackCircuitOpenErrorInit {
  method: string;
  reason: "rate_limited" | "failing";
  retryAfterSeconds: number;
}

/**
 * Thrown instead of sending a request while a method is cooling down. Slack never saw the call, so
 * sending it again later is safe, even for a write.
 * @see https://docs.slack.dev/apis/web-api/rate-limits#headers
 */
export class SlackCircuitOpenError extends SlackError {
  constructor(init: SlackCircuitOpenErrorInit) {
    const isRateLimited = init.reason === "rate_limited";
    const problem = isRateLimited ? "is rate limited" : "keeps failing";
    super({
      code: isRateLimited ? ErrorCode.E_RATE_LIMIT : ErrorCode.E_API,
      message: `${init.method} was not sent: it ${problem}, try again in ${init.retryAfterSeconds}s`,
      method: init.method,
      retryAfterSeconds: init.retryAfterSeconds,
    });
    this.name = "SlackCircuitOpenError";
  }
}

/**
 * True when the value is an error thrown by this SDK.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export function isSlackError(value: unknown): value is SlackError {
  return value instanceof SlackError;
}

/** Map Slack's `error` string and HTTP status to an `ErrorCode`. */
function codeForSlackError(slackError: string, status: number): ErrorCode {
  if (status === 429) return ErrorCode.E_RATE_LIMIT;
  switch (slackError) {
    case "invalid_auth":
    case "not_authed":
    case "token_revoked":
    case "account_inactive":
    case "missing_scope":
      return ErrorCode.E_AUTH;
    case "ratelimited":
    case "rate_limited":
      return ErrorCode.E_RATE_LIMIT;
    case "channel_not_found":
    case "user_not_found":
    case "message_not_found":
      return ErrorCode.E_NOT_FOUND;
    default:
      return ErrorCode.E_API;
  }
}
