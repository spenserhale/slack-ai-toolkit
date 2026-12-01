import { ErrorCode, SlackError } from "./errors.js";

/** Slack's documented window: five minutes. */
export const DEFAULT_TOLERANCE_SECONDS = 300;

const SIGNATURE_PATTERN = /^v0=([0-9a-f]{64})$/i;
const TIMESTAMP_PATTERN = /^\d+$/;

/**
 * Input for `verifySlackSignature`.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export interface VerifySlackSignatureOptions {
  signingSecret: string;
  /** The `x-slack-request-timestamp` header. */
  timestamp: string;
  /** The `x-slack-signature` header. */
  signature: string;
  /** The raw request body, before any decoding. */
  body: string;
  /** Clock in epoch milliseconds. Defaults to `Date.now`. */
  now?: () => number;
  /** Largest allowed gap between `timestamp` and `now`, in seconds. Defaults to 300. */
  toleranceSeconds?: number;
}

/**
 * Check a request's Slack signature and timestamp.
 *
 * Throws `E_CONFIG` when the signing secret is empty. Some runtimes accept an empty HMAC key, which
 * would let anyone sign a request.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export async function verifySlackSignature(options: VerifySlackSignatureOptions): Promise<boolean> {
  requireSigningSecret(options.signingSecret);
  if (!isFreshTimestamp(options.timestamp, options.now, options.toleranceSeconds)) return false;

  const signatureHex = SIGNATURE_PATTERN.exec(options.signature)?.[1];
  if (signatureHex === undefined) return false;

  const key = await importSigningKey(options.signingSecret, "verify");
  return crypto.subtle.verify(
    "HMAC",
    key,
    hexToBytes(signatureHex),
    encodeBaseString(options.timestamp, options.body),
  );
}

/**
 * The signature headers Slack sends with every request.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export interface SlackSignatureHeaders {
  "x-slack-request-timestamp": string;
  "x-slack-signature": string;
}

/**
 * Sign a body the way Slack does, for tests and for replaying a request against a local server.
 * `timestamp` is in Unix seconds and defaults to the current time.
 * @see https://docs.slack.dev/authentication/verifying-requests-from-slack
 */
export async function signSlackRequest(
  signingSecret: string,
  body: string,
  timestamp: number = Math.floor(Date.now() / 1000),
): Promise<SlackSignatureHeaders> {
  requireSigningSecret(signingSecret);
  const key = await importSigningKey(signingSecret, "sign");
  const digest = await crypto.subtle.sign("HMAC", key, encodeBaseString(String(timestamp), body));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));
  return {
    "x-slack-request-timestamp": String(timestamp),
    "x-slack-signature": `v0=${hex.join("")}`,
  };
}

/** True when the header is a whole number of seconds within the window around now. */
export function isFreshTimestamp(
  timestamp: string,
  now: () => number = Date.now,
  toleranceSeconds: number = DEFAULT_TOLERANCE_SECONDS,
): boolean {
  if (!TIMESTAMP_PATTERN.test(timestamp)) return false;
  return Math.abs(now() / 1000 - Number(timestamp)) <= toleranceSeconds;
}

function requireSigningSecret(signingSecret: string): void {
  if (typeof signingSecret !== "string" || signingSecret === "") {
    throw new SlackError({ code: ErrorCode.E_CONFIG, message: "signingSecret is empty" });
  }
}

function importSigningKey(signingSecret: string, usage: "sign" | "verify") {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

// No return type: DOM and Workers typings disagree on what `encode` returns, and either one works.
function encodeBaseString(timestamp: string, body: string) {
  return new TextEncoder().encode(`v0:${timestamp}:${body}`);
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from({ length: hex.length / 2 }, (_, index) =>
    Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16),
  );
}
