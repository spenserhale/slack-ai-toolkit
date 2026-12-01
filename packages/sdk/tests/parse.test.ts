import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { type SlackRequest, parseSlackRequest, signSlackRequest } from "../src/index.js";
import {
  APP_MENTION_ENVELOPE,
  BLOCK_ACTIONS_PAYLOAD,
  MESSAGE_ACTION_PAYLOAD,
  SHORTCUT_PAYLOAD,
  SLACK_EXAMPLE,
  VIEW_CLOSED_PAYLOAD,
  VIEW_SUBMISSION_PAYLOAD,
} from "./fixtures/requests.js";

const signingSecret = "test-signing-secret";
const unixSeconds = 1_700_000_000;
const now = () => unixSeconds * 1000;
const JSON_TYPE = "application/json";
const FORM_TYPE = "application/x-www-form-urlencoded";

afterEach(() => {
  vi.restoreAllMocks();
});

async function signedRequest(
  body: string,
  contentType: string,
  extraHeaders: Record<string, string> = {},
): Promise<Request> {
  const signature = await signSlackRequest(signingSecret, body, unixSeconds);
  return new Request("https://worker.example/slack", {
    method: "POST",
    headers: { "content-type": contentType, ...signature, ...extraHeaders },
    body,
  });
}

async function parse(
  body: string,
  contentType: string,
  extraHeaders?: Record<string, string>,
): Promise<SlackRequest> {
  const request = await signedRequest(body, contentType, extraHeaders);
  return parseSlackRequest(request, { signingSecret, now });
}

const interactionBody = (payload: unknown) =>
  new URLSearchParams({ payload: JSON.stringify(payload) }).toString();

describe("parseSlackRequest", () => {
  it("parses url_verification", async () => {
    const body = JSON.stringify({ token: "t", challenge: "3eZbrw1a", type: "url_verification" });
    expect(await parse(body, JSON_TYPE)).toEqual({
      kind: "url_verification",
      challenge: "3eZbrw1a",
      retry: null,
    });
  });

  it("parses an event", async () => {
    const body = JSON.stringify(APP_MENTION_ENVELOPE);
    expect(await parse(body, "application/json; charset=utf-8")).toEqual({
      kind: "event",
      envelope: APP_MENTION_ENVELOPE,
      retry: null,
    });
  });

  it("passes through an event type it has no type for", async () => {
    const envelope = { ...APP_MENTION_ENVELOPE, event: { type: "team_join", user: { id: "U1" } } };
    expect(await parse(JSON.stringify(envelope), JSON_TYPE)).toMatchObject({
      kind: "event",
      envelope: { event: { type: "team_join" } },
    });
  });

  it("parses app_rate_limited", async () => {
    const body = JSON.stringify({
      token: "t",
      type: "app_rate_limited",
      team_id: "T123456",
      minute_rate_limited: 1518467820,
      api_app_id: "A123456",
    });
    expect(await parse(body, JSON_TYPE)).toEqual({
      kind: "app_rate_limited",
      team_id: "T123456",
      api_app_id: "A123456",
      minute_rate_limited: 1518467820,
      retry: null,
    });
  });

  it.each([
    ["block_actions", BLOCK_ACTIONS_PAYLOAD],
    ["view_submission", VIEW_SUBMISSION_PAYLOAD],
    ["view_closed", VIEW_CLOSED_PAYLOAD],
    ["shortcut", SHORTCUT_PAYLOAD],
    ["message_action", MESSAGE_ACTION_PAYLOAD],
  ])("parses a %s interaction", async (_type, payload) => {
    expect(await parse(interactionBody(payload), FORM_TYPE)).toEqual({
      kind: "interaction",
      payload,
      retry: null,
    });
  });

  it("parses a slash command", async () => {
    const request = new Request("https://worker.example/slack", {
      method: "POST",
      headers: {
        "content-type": FORM_TYPE,
        "x-slack-request-timestamp": SLACK_EXAMPLE.timestamp,
        "x-slack-signature": SLACK_EXAMPLE.signature,
      },
      body: SLACK_EXAMPLE.body,
    });
    const result = await parseSlackRequest(request, {
      signingSecret: SLACK_EXAMPLE.signingSecret,
      now: () => Number(SLACK_EXAMPLE.timestamp) * 1000,
    });
    expect(result).toMatchObject({
      kind: "command",
      command: {
        command: "/webhook-collect",
        text: "",
        user_id: "U2CERLKJA",
        channel_id: "G8PSS9T3V",
        response_url:
          "https://hooks.slack.com/commands/T1DC2JH3J/397700885554/96rGlfmibIGlgcZRskXaIFfN",
      },
    });
  });

  it("reads the body once", async () => {
    const request = await signedRequest(JSON.stringify(APP_MENTION_ENVELOPE), JSON_TYPE);
    const readers = (["text", "json", "formData", "arrayBuffer", "blob", "clone"] as const).map(
      (reader) => vi.spyOn(request, reader),
    );
    const result = await parseSlackRequest(request, { signingSecret, now });
    expect(result.kind).toBe("event");
    expect(readers.flatMap((reader) => reader.mock.calls)).toHaveLength(1);
    expect(request.bodyUsed).toBe(true);
  });

  describe("retry", () => {
    it("reads the retry headers", async () => {
      const result = await parse(JSON.stringify(APP_MENTION_ENVELOPE), JSON_TYPE, {
        "x-slack-retry-num": "2",
        "x-slack-retry-reason": "http_timeout",
      });
      expect(result.retry).toEqual({ num: 2, reason: "http_timeout" });
    });

    it("has a null reason when Slack sends none", async () => {
      const result = await parse(JSON.stringify(APP_MENTION_ENVELOPE), JSON_TYPE, {
        "x-slack-retry-num": "1",
      });
      expect(result.retry).toEqual({ num: 1, reason: null });
    });

    it("is null when the number is malformed", async () => {
      const result = await parse(JSON.stringify(APP_MENTION_ENVELOPE), JSON_TYPE, {
        "x-slack-retry-num": "soon",
      });
      expect(result.retry).toBeNull();
    });

    it("is present on an invalid request too", async () => {
      const result = await parse("{", JSON_TYPE, { "x-slack-retry-num": "3" });
      expect(result).toEqual({
        kind: "invalid",
        reason: "bad_body",
        retry: { num: 3, reason: null },
      });
    });
  });

  describe("invalid", () => {
    it.each(["x-slack-request-timestamp", "x-slack-signature"])(
      "reports missing_headers without %s",
      async (header) => {
        const request = await signedRequest("{}", JSON_TYPE);
        request.headers.delete(header);
        expect(await parseSlackRequest(request, { signingSecret, now })).toEqual({
          kind: "invalid",
          reason: "missing_headers",
          retry: null,
        });
      },
    );

    it.each([301, -301])("reports stale_timestamp when off by %d seconds", async (offset) => {
      const request = await signedRequest("{}", JSON_TYPE);
      const result = await parseSlackRequest(request, {
        signingSecret,
        now: () => (unixSeconds + offset) * 1000,
      });
      expect(result).toMatchObject({ kind: "invalid", reason: "stale_timestamp" });
    });

    it("honors a custom window", async () => {
      const request = await signedRequest("{}", JSON_TYPE);
      const result = await parseSlackRequest(request, {
        signingSecret,
        toleranceSeconds: 5,
        now: () => (unixSeconds + 6) * 1000,
      });
      expect(result).toMatchObject({ kind: "invalid", reason: "stale_timestamp" });
    });

    it.each([
      [JSON.stringify(APP_MENTION_ENVELOPE), JSON_TYPE],
      [interactionBody(BLOCK_ACTIONS_PAYLOAD), FORM_TYPE],
    ])("reports bad_signature before any JSON parsing", async (body, contentType) => {
      const request = await signedRequest(body, contentType);
      const jsonParse = vi.spyOn(JSON, "parse");
      const result = await parseSlackRequest(request, { signingSecret: "other", now });
      const parseCalls = jsonParse.mock.calls.length;
      jsonParse.mockRestore();
      expect(result).toEqual({ kind: "invalid", reason: "bad_signature", retry: null });
      expect(parseCalls).toBe(0);
    });

    it.each([
      ["broken JSON", "{", JSON_TYPE],
      ["a JSON array", "[]", JSON_TYPE],
      ["JSON null", "null", JSON_TYPE],
      ["an unknown JSON type", '{"type":"other"}', JSON_TYPE],
      ["no challenge", '{"type":"url_verification"}', JSON_TYPE],
      ["no event", '{"type":"event_callback","event_id":"Ev1"}', JSON_TYPE],
      ["no event_id", '{"type":"event_callback","event":{"type":"message"}}', JSON_TYPE],
      ["no rate limit fields", '{"type":"app_rate_limited"}', JSON_TYPE],
      ["broken payload JSON", "payload=%7B", FORM_TYPE],
      ["an unknown interaction", interactionBody({ type: "block_suggestion" }), FORM_TYPE],
      ["block_actions without actions", interactionBody({ type: "block_actions" }), FORM_TYPE],
      ["an unrelated form", "a=b", FORM_TYPE],
      ["an empty body", "", JSON_TYPE],
      ["an unknown content type", "{}", "text/plain"],
    ])("reports bad_body for %s", async (_name, body, contentType) => {
      expect(await parse(body, contentType)).toMatchObject({ kind: "invalid", reason: "bad_body" });
    });
  });
});
