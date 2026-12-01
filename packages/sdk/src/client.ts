import { Circuit, type CircuitReason, type Outcome } from "./circuit.js";
import { ErrorCode, SlackApiError, SlackCircuitOpenError, SlackError } from "./errors.js";
import {
  DEFAULT_TIMEOUT_MS,
  type FetchFunction,
  type PostResponse,
  type RequestBody,
  defaultFetch,
  isRecord,
  post,
  redact,
} from "./http.js";
import {
  type AuthTestResponse,
  type ChatDeleteParams,
  type ChatDeleteResponse,
  type ChatGetPermalinkParams,
  type ChatGetPermalinkResponse,
  type ChatPostEphemeralParams,
  type ChatPostEphemeralResponse,
  type ChatPostMessageParams,
  type ChatPostMessageResponse,
  type ChatUpdateParams,
  type ChatUpdateResponse,
  type ConversationsHistoryParams,
  type ConversationsInfoParams,
  type ConversationsInfoResponse,
  type ConversationsMessagesResponse,
  type ConversationsRepliesParams,
  type FilesCompleteUploadExternalResponse,
  type FilesGetUploadUrlExternalResponse,
  type FilesUploadV2Params,
  JSON_METHODS,
  READ_METHODS,
  type ReactionsAddParams,
  type ReactionsRemoveParams,
  type SlackApiResponse,
  type UsersInfoParams,
  type UsersInfoResponse,
  type ViewsOpenParams,
  type ViewsPublishParams,
  type ViewsResponse,
  type ViewsUpdateParams,
} from "./methods.js";

const DEFAULT_BASE_URL = "https://slack.com/api/";
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_MAX_WAIT_MS = 30_000;
/** `setTimeout` fires at once for anything longer. */
const LONGEST_TIMER_MS = 2_147_483_647;
/** Wait before the first retry of a read after a 5xx. It doubles each time. */
const FIRST_READ_RETRY_WAIT_MS = 1000;
/** Errors that mean Slack failed, whatever the HTTP status. */
const SERVER_ERRORS: ReadonlySet<unknown> = new Set([
  "fatal_error",
  "internal_error",
  "service_unavailable",
]);

/**
 * Options for `SlackClient`.
 * @see https://docs.slack.dev/apis/web-api
 */
export interface SlackClientOptions {
  /** Bot token. */
  token: string;
  fetch?: FetchFunction;
  /** Defaults to `https://slack.com/api/`. */
  baseUrl?: string;
  /** How many times one call may wait and try again. Defaults to 2. Zero throws at once. */
  maxRetries?: number;
  /** Longest single wait in milliseconds. A longer one throws at once. Defaults to 30 seconds. */
  maxWaitMs?: number;
  /** Timeout for each request in milliseconds. Defaults to 10 seconds. */
  timeoutMs?: number;
  /** Waits between tries. Defaults to `setTimeout`. */
  sleep?: (milliseconds: number) => Promise<void>;
  /** Clock in epoch milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

/**
 * Slack Web API client for one bot token.
 *
 * Each method has a circuit breaker, kept in memory for the life of the client. Only a rate-limited
 * call, or a read after a 5xx, is sent again: after any other failure Slack may have done the work.
 * @see https://docs.slack.dev/apis/web-api
 */
export class SlackClient {
  // Private so the token stays out of JSON and inspection output.
  readonly #token: string;
  readonly #fetch: FetchFunction;
  readonly #baseUrl: string;
  readonly #maxRetries: number;
  readonly #maxWaitMs: number;
  readonly #timeoutMs: number;
  readonly #sleep: (milliseconds: number) => Promise<void>;
  readonly #now: () => number;
  readonly #circuits = new Map<string, Circuit>();

  constructor(options: SlackClientOptions) {
    const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    const maxWaitMs = options.maxWaitMs ?? DEFAULT_MAX_WAIT_MS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    // A stray newline in a token makes fetch throw an error that quotes the header.
    if (typeof options.token !== "string" || !/^[\x21-\x7e]+$/.test(options.token)) {
      throw configError("token must be a non-empty string without spaces or control characters");
    }
    if (!Number.isInteger(maxRetries) || maxRetries < 0) {
      throw configError("maxRetries must be a whole number of at least 0");
    }
    if (!Number.isInteger(maxWaitMs) || maxWaitMs < 0 || maxWaitMs > LONGEST_TIMER_MS) {
      throw configError(`maxWaitMs must be a whole number from 0 to ${LONGEST_TIMER_MS}`);
    }
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
      throw configError("timeoutMs must be a whole number of at least 1");
    }
    this.#token = options.token;
    this.#fetch = options.fetch ?? defaultFetch;
    this.#baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/*$/, "/");
    this.#maxRetries = maxRetries;
    this.#maxWaitMs = maxWaitMs;
    this.#timeoutMs = timeoutMs;
    this.#sleep =
      options.sleep ?? ((milliseconds) => new Promise((wake) => setTimeout(wake, milliseconds)));
    this.#now = options.now ?? Date.now;
  }

  /**
   * Call any Web API method.
   * @see https://docs.slack.dev/reference/methods
   */
  async call<T extends object = SlackApiResponse>(method: string, params: object = {}): Promise<T> {
    const { contentType, body } = JSON_METHODS.has(method)
      ? { contentType: "application/json; charset=utf-8", body: JSON.stringify(params) }
      : { contentType: "application/x-www-form-urlencoded; charset=utf-8", body: toForm(params) };
    const response = await this.#send(method, `${this.#baseUrl}${method}`, body, {
      authorization: `Bearer ${this.#token}`,
      "content-type": contentType,
    });
    return this.#readResult<T>(method, response);
  }

  /**
   * Yield each page of a cursor-paginated method.
   * @see https://docs.slack.dev/apis/web-api/pagination
   */
  async *paginate<T extends SlackApiResponse = SlackApiResponse>(
    method: string,
    params: object = {},
  ): AsyncGenerator<T, void, undefined> {
    let cursor: string | null | undefined;
    do {
      const page: T = await this.call<T>(method, cursor ? { ...params, cursor } : params);
      yield page;
      cursor = page.response_metadata?.next_cursor;
    } while (cursor);
  }

  /**
   * `chat.*` methods.
   * @see https://docs.slack.dev/reference/methods/chat.postMessage
   */
  readonly chat = {
    postMessage: (params: ChatPostMessageParams) =>
      this.call<ChatPostMessageResponse>("chat.postMessage", params),
    update: (params: ChatUpdateParams) => this.call<ChatUpdateResponse>("chat.update", params),
    postEphemeral: (params: ChatPostEphemeralParams) =>
      this.call<ChatPostEphemeralResponse>("chat.postEphemeral", params),
    delete: (params: ChatDeleteParams) => this.call<ChatDeleteResponse>("chat.delete", params),
    getPermalink: (params: ChatGetPermalinkParams) =>
      this.call<ChatGetPermalinkResponse>("chat.getPermalink", params),
  };

  /**
   * `reactions.*` methods.
   * @see https://docs.slack.dev/reference/methods/reactions.add
   */
  readonly reactions = {
    add: (params: ReactionsAddParams) => this.call("reactions.add", params),
    remove: (params: ReactionsRemoveParams) => this.call("reactions.remove", params),
  };

  /**
   * `conversations.*` methods.
   * @see https://docs.slack.dev/reference/methods/conversations.history
   */
  readonly conversations = {
    replies: (params: ConversationsRepliesParams) =>
      this.call<ConversationsMessagesResponse>("conversations.replies", params),
    history: (params: ConversationsHistoryParams) =>
      this.call<ConversationsMessagesResponse>("conversations.history", params),
    info: (params: ConversationsInfoParams) =>
      this.call<ConversationsInfoResponse>("conversations.info", params),
  };

  /**
   * `users.*` methods.
   * @see https://docs.slack.dev/reference/methods/users.info
   */
  readonly users = {
    info: (params: UsersInfoParams) => this.call<UsersInfoResponse>("users.info", params),
  };

  /**
   * `auth.*` methods.
   * @see https://docs.slack.dev/reference/methods/auth.test
   */
  readonly auth = {
    test: () => this.call<AuthTestResponse>("auth.test"),
  };

  /**
   * `views.*` methods.
   * @see https://docs.slack.dev/reference/methods/views.open
   */
  readonly views = {
    open: (params: ViewsOpenParams) => this.call<ViewsResponse>("views.open", params),
    update: (params: ViewsUpdateParams) => this.call<ViewsResponse>("views.update", params),
    publish: (params: ViewsPublishParams) => this.call<ViewsResponse>("views.publish", params),
  };

  /**
   * File uploads.
   * @see https://docs.slack.dev/messaging/working-with-files#uploading_files
   */
  readonly files = {
    uploadV2: (params: FilesUploadV2Params) => this.#uploadFile(params),
  };

  async #uploadFile(params: FilesUploadV2Params): Promise<FilesCompleteUploadExternalResponse> {
    const { filename, file, title, alt_txt, snippet_type, ...shareParams } = params;
    const content = typeof file === "string" ? new TextEncoder().encode(file) : file;
    const { upload_url, file_id } = await this.call<FilesGetUploadUrlExternalResponse>(
      "files.getUploadURLExternal",
      {
        filename,
        length: content instanceof Blob ? content.size : content.byteLength,
        alt_txt,
        snippet_type,
      },
    );

    // The upload URL carries its own credential, so the bot token is not sent to it.
    const upload = await this.#send("files.uploadV2", upload_url, content, {
      "content-type": "application/octet-stream",
    });
    if (!upload.ok) {
      throw new SlackError({
        code: ErrorCode.E_API,
        message: `files.uploadV2 could not send the file (HTTP ${upload.status})`,
        method: "files.uploadV2",
        status: upload.status,
      });
    }

    return this.call<FilesCompleteUploadExternalResponse>("files.completeUploadExternal", {
      files: [{ id: file_id, title }],
      ...shareParams,
    });
  }

  /** POST through the method's circuit breaker, waiting and trying again where that is safe. */
  async #send(
    operation: string,
    url: string,
    body: RequestBody,
    headers: Record<string, string>,
  ): Promise<PostResponse> {
    const circuit = this.#circuitFor(operation);
    let retryCount = 0;
    let waitedOutUntil: number | undefined;
    const mayWait = (milliseconds: number) =>
      retryCount < this.#maxRetries && milliseconds <= this.#maxWaitMs;
    const wait = async (milliseconds: number) => {
      retryCount += 1;
      waitedOutUntil = circuit.openUntil;
      await this.#sleep(milliseconds);
    };

    for (;;) {
      const admission = circuit.admit(waitedOutUntil);
      if (admission.kind === "open") {
        const { reason, waitMs } = admission;
        if (!mayWait(waitMs)) throw circuitOpenError(operation, reason, waitMs);
        await wait(waitMs);
        continue;
      }

      let response: PostResponse;
      try {
        response = await post({
          operation,
          url,
          headers,
          body,
          fetch: this.#fetch,
          timeoutMs: this.#timeoutMs,
          secrets: [this.#token, url],
        });
      } catch (error) {
        admission.settle({ kind: "failed", waitMs: undefined });
        throw error;
      }

      const outcome = readOutcome(response);
      admission.settle(outcome);
      if (outcome.kind === "healthy") return response;

      const cooldownMs = circuit.remainingMs;
      if (outcome.kind === "rate_limited") {
        if (!mayWait(cooldownMs)) {
          throw new SlackApiError({
            slackError: response.json?.error === "rate_limited" ? "rate_limited" : "ratelimited",
            method: operation,
            status: response.status,
            retryAfterSeconds: toSeconds(cooldownMs),
          });
        }
        await wait(cooldownMs);
        continue;
      }

      const readRetryWaitMs = outcome.waitMs ?? FIRST_READ_RETRY_WAIT_MS * 2 ** retryCount;
      const waitMs = Math.max(cooldownMs, readRetryWaitMs);
      if (!READ_METHODS.has(operation) || !mayWait(waitMs)) return response;
      await wait(waitMs);
    }
  }

  #circuitFor(operation: string): Circuit {
    const existing = this.#circuits.get(operation);
    if (existing) return existing;
    const circuit = new Circuit(this.#now);
    this.#circuits.set(operation, circuit);
    return circuit;
  }

  #readResult<T extends object>(method: string, response: PostResponse): T {
    const { status, retryAfterSeconds } = response;
    const result = response.json;
    if (result?.ok === true && response.ok) return result as T;

    if (result?.ok === false) {
      const metadata = isRecord(result.response_metadata) ? result.response_metadata : {};
      throw new SlackApiError({
        slackError: this.#readText(result.error) ?? "unknown_error",
        method,
        status,
        needed: this.#readText(result.needed),
        provided: this.#readText(result.provided),
        messages: this.#readTexts(metadata.messages),
        warnings: this.#readTexts(metadata.warnings),
        retryAfterSeconds,
      });
    }
    throw new SlackError({
      code: response.ok ? ErrorCode.E_PARSE : ErrorCode.E_API,
      message: response.ok
        ? `${method} returned a body that is not a Slack response`
        : `${method} failed (HTTP ${status})`,
      method,
      status,
      retryAfterSeconds,
    });
  }

  #readText(value: unknown): string | undefined {
    return typeof value === "string" ? redact(value, [this.#token]) : undefined;
  }

  #readTexts(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.map((item) => this.#readText(item)).filter((item) => item !== undefined);
  }
}

/** Form-encode, sending nested values as JSON the way Slack expects. */
function toForm(params: object): string {
  const form = new URLSearchParams();
  for (const [name, value] of Object.entries(params) as [string, unknown][]) {
    if (value === undefined || value === null) continue;
    form.set(name, typeof value === "string" ? value : JSON.stringify(value));
  }
  return form.toString();
}

/** What a response shows about Slack's health. Refusing a call, as in `not_in_channel`, is healthy. */
function readOutcome({ status, json, retryAfterSeconds }: PostResponse): Outcome {
  const slackError = json?.ok === false ? json.error : undefined;
  const waitMs = retryAfterSeconds === undefined ? undefined : retryAfterSeconds * 1000;
  if (status === 429 || slackError === "ratelimited" || slackError === "rate_limited") {
    return { kind: "rate_limited", waitMs };
  }
  if (status >= 500 || SERVER_ERRORS.has(slackError)) return { kind: "failed", waitMs };
  return { kind: "healthy" };
}

function toSeconds(milliseconds: number): number {
  return Math.ceil(milliseconds / 1000);
}

function circuitOpenError(
  method: string,
  reason: CircuitReason,
  waitMs: number,
): SlackCircuitOpenError {
  return new SlackCircuitOpenError({ method, reason, retryAfterSeconds: toSeconds(waitMs) });
}

function configError(message: string): SlackError {
  return new SlackError({ code: ErrorCode.E_CONFIG, message });
}
