import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  JSON_METHODS,
  type ModalView,
  SlackClient,
  type SlackClientOptions,
  isSlackError,
} from "../src/index.js";
import { type Replies, TOKEN, hangUntilAborted, rateLimited, setup } from "./helpers/client.js";
import { jsonReply, rejection, sentBody } from "./helpers/fake-fetch.js";

const FORM_TYPE = "application/x-www-form-urlencoded; charset=utf-8";
const JSON_TYPE = "application/json; charset=utf-8";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("constructor", () => {
  it.each(["", " ", "xoxb-a b", "xoxb-a\n", "xoxb-é", undefined])(
    "rejects the token %j with E_CONFIG and does not echo it",
    (token) => {
      try {
        new SlackClient({ token: token as string });
      } catch (error) {
        expect(error).toMatchObject({ code: "E_CONFIG" });
        expect(String(error)).not.toContain("xoxb");
        return;
      }
      throw new Error("Expected the constructor to throw");
    },
  );

  it.each([
    { maxRetries: -1 },
    { maxRetries: 1.5 },
    { maxWaitMs: -1 },
    { maxWaitMs: 1.5 },
    { maxWaitMs: 2_147_483_648 },
    { timeoutMs: 0 },
    { timeoutMs: Number.NaN },
  ])("rejects %j with E_CONFIG", (options) => {
    expect(() => new SlackClient({ token: TOKEN, ...options })).toThrowError(
      expect.objectContaining({ code: "E_CONFIG" }),
    );
  });
});

describe("call", () => {
  it("posts with a bearer token and returns the response", async () => {
    const { client, requests } = setup([jsonReply({ ok: true, ts: "1.0" })]);
    expect(await client.call("chat.postMessage", { channel: "C1", text: "hi" })).toEqual({
      ok: true,
      ts: "1.0",
    });
    expect(requests[0]?.url).toBe("https://slack.com/api/chat.postMessage");
    expect(requests[0]?.init.method).toBe("POST");
    expect(requests[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it.each(["https://slack.example/api", "https://slack.example/api/"])(
    "uses the base URL %s",
    async (baseUrl) => {
      const { client, requests } = setup([jsonReply({ ok: true })], { baseUrl });
      await client.call("auth.test");
      expect(requests[0]?.url).toBe("https://slack.example/api/auth.test");
    },
  );

  it("lists exactly the methods whose docs accept JSON", () => {
    expect([...JSON_METHODS].sort()).toEqual([
      "auth.test",
      "chat.delete",
      "chat.postEphemeral",
      "chat.postMessage",
      "chat.update",
      "conversations.history",
      "files.completeUploadExternal",
      "reactions.add",
      "reactions.remove",
      "views.open",
      "views.publish",
      "views.update",
    ]);
  });

  it.each([...JSON_METHODS])("sends JSON to %s", async (method) => {
    const { client, requests } = setup([jsonReply({ ok: true })]);
    const params = { channel: "C1", blocks: [{ type: "divider" }], unfurl_links: false };
    await client.call(method, params);
    expect(requests[0]?.headers.get("content-type")).toBe(JSON_TYPE);
    expect(sentBody(requests[0])).toEqual(params);
  });

  it.each([
    "chat.getPermalink",
    "conversations.info",
    "conversations.replies",
    "files.getUploadURLExternal",
    "users.info",
    "some.futureMethod",
  ])("sends a form to %s", async (method) => {
    const { client, requests } = setup([jsonReply({ ok: true })]);
    await client.call(method, {
      channel: "C1&C2",
      limit: 20,
      inclusive: true,
      blocks: [{ type: "divider" }],
      cursor: undefined,
      latest: null,
    });
    expect(requests[0]?.headers.get("content-type")).toBe(FORM_TYPE);
    expect(sentBody(requests[0])).toEqual({
      channel: "C1&C2",
      limit: "20",
      inclusive: "true",
      blocks: '[{"type":"divider"}]',
    });
  });

  it("calls the global fetch unbound, the way workerd needs", async () => {
    const receivers: unknown[] = [];
    vi.stubGlobal("fetch", function (this: unknown) {
      receivers.push(this);
      return Promise.resolve(jsonReply({ ok: true }));
    });
    await new SlackClient({ token: TOKEN }).call("auth.test");
    expect(receivers).toHaveLength(1);
    expect(receivers[0] === undefined || receivers[0] === globalThis).toBe(true);
  });
});

describe("errors", () => {
  it.each([
    ["invalid_auth", "E_AUTH"],
    ["not_authed", "E_AUTH"],
    ["token_revoked", "E_AUTH"],
    ["account_inactive", "E_AUTH"],
    ["missing_scope", "E_AUTH"],
    ["ratelimited", "E_RATE_LIMIT"],
    ["rate_limited", "E_RATE_LIMIT"],
    ["channel_not_found", "E_NOT_FOUND"],
    ["user_not_found", "E_NOT_FOUND"],
    ["message_not_found", "E_NOT_FOUND"],
    ["not_in_channel", "E_API"],
    ["invalid_blocks", "E_API"],
  ])("maps %s to %s", async (slackError, code) => {
    const { client } = setup([jsonReply({ ok: false, error: slackError })]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({
      name: "SlackApiError",
      code,
      slackError,
      method: "chat.postMessage",
      status: 200,
    });
  });

  it("carries scopes and response metadata", async () => {
    const { client } = setup([
      jsonReply({
        ok: false,
        error: "missing_scope",
        needed: "chat:write",
        provided: "users:read,reactions:write",
        response_metadata: { messages: ["[ERROR] no scope"], warnings: ["missing_charset"] },
      }),
    ]);
    const error = await rejection(client.call("chat.postMessage"));
    expect(error).toMatchObject({
      needed: "chat:write",
      provided: "users:read,reactions:write",
      messages: ["[ERROR] no scope"],
      warnings: ["missing_charset"],
    });
    expect(JSON.parse(JSON.stringify(error))).toMatchObject({
      name: "SlackApiError",
      code: "E_AUTH",
      slackError: "missing_scope",
      needed: "chat:write",
    });
    expect(isSlackError(error)).toBe(true);
  });

  it.each([
    ["a 200 that is not JSON", new Response("<html>"), "E_PARSE"],
    ["a 200 with no ok field", jsonReply({ hello: 1 }), "E_PARSE"],
    ["an empty 200", new Response(""), "E_PARSE"],
    ["a 503 that is not JSON", new Response("busy", { status: 503 }), "E_API"],
    ["a redirect", new Response(null, { status: 302 }), "E_API"],
    ["a 500 that claims ok", jsonReply({ ok: true }, { status: 500 }), "E_API"],
  ])("maps %s to %s", async (_name, reply, code) => {
    const { client } = setup([reply]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({ code });
  });

  it("maps a failed fetch to E_NETWORK", async () => {
    const { client } = setup([new TypeError("connection reset")]);
    expect(await rejection(client.call("auth.test"))).toMatchObject({
      code: "E_NETWORK",
      message: "auth.test network error: connection reset",
    });
  });
});

describe("timeouts", () => {
  it("aborts a request that takes too long", async () => {
    const { client, requests } = setup([hangUntilAborted], { timeoutMs: 5 });
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({
      code: "E_TIMEOUT",
      method: "chat.postMessage",
      message: "chat.postMessage timed out after 5ms",
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.init.signal?.aborted).toBe(true);
  });

  it("covers a body that never finishes", async () => {
    const stalledBody = ({ signal }: RequestInit): Promise<Response> => {
      const stream = new ReadableStream({
        start(controller) {
          signal?.addEventListener("abort", () => controller.error(signal.reason));
        },
      });
      return Promise.resolve(new Response(stream));
    };
    const { client } = setup([stalledBody], { timeoutMs: 5 });
    expect(await rejection(client.call("users.info"))).toMatchObject({ code: "E_TIMEOUT" });
  });

  it("gives each retry its own timeout", async () => {
    const { client, requests } = setup([rateLimited(), jsonReply({ ok: true })]);
    await client.call("users.info");
    expect(requests[0]?.init.signal).not.toBe(requests[1]?.init.signal);
  });
});

describe("paginate", () => {
  const page = (id: number, next_cursor?: string | null) =>
    jsonReply({
      ok: true,
      id,
      ...(next_cursor !== undefined && { response_metadata: { next_cursor } }),
    });

  async function collect(replies: Replies) {
    const { client, requests } = setup(replies);
    const pages: unknown[] = [];
    const params = { channel: "C1", ts: "1.0" };
    for await (const result of client.paginate("conversations.replies", params)) pages.push(result);
    return { pages, bodies: requests.map(sentBody) };
  }

  it("follows next_cursor and stops on an empty one", async () => {
    const { pages, bodies } = await collect([page(1, "abc="), page(2, "def="), page(3, "")]);
    expect(pages).toMatchObject([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(bodies).toEqual([
      { channel: "C1", ts: "1.0" },
      { channel: "C1", ts: "1.0", cursor: "abc=" },
      { channel: "C1", ts: "1.0", cursor: "def=" },
    ]);
  });

  it.each([undefined, null])("stops when next_cursor is %s", async (cursor) => {
    const { pages } = await collect([page(1, cursor)]);
    expect(pages).toHaveLength(1);
  });

  it("fetches no more pages once the caller stops", async () => {
    const { client, requests } = setup([page(1, "abc="), page(2, "")]);
    for await (const _page of client.paginate("conversations.replies")) break;
    expect(requests).toHaveLength(1);
  });

  it("starts from the caller's cursor", async () => {
    const { client, requests } = setup([page(1, "")]);
    for await (const _page of client.paginate("users.list", { cursor: "start=" })) break;
    expect(sentBody(requests[0])).toEqual({ cursor: "start=" });
  });
});

describe("typed wrappers", () => {
  const view: ModalView = { type: "modal", title: { type: "plain_text", text: "t" }, blocks: [] };

  it.each<[string, (client: SlackClient) => Promise<unknown>, Record<string, unknown>]>([
    [
      "chat.postMessage",
      (client) => client.chat.postMessage({ channel: "C1", text: "hi", thread_ts: "1.0" }),
      { channel: "C1", text: "hi", thread_ts: "1.0" },
    ],
    [
      "chat.update",
      (client) => client.chat.update({ channel: "C1", ts: "1.0", text: "hi" }),
      { channel: "C1", ts: "1.0", text: "hi" },
    ],
    [
      "chat.postEphemeral",
      (client) => client.chat.postEphemeral({ channel: "C1", user: "U1", text: "hi" }),
      { channel: "C1", user: "U1", text: "hi" },
    ],
    [
      "chat.delete",
      (client) => client.chat.delete({ channel: "C1", ts: "1.0" }),
      { channel: "C1", ts: "1.0" },
    ],
    [
      "chat.getPermalink",
      (client) => client.chat.getPermalink({ channel: "C1", message_ts: "1.0" }),
      { channel: "C1", message_ts: "1.0" },
    ],
    [
      "reactions.add",
      (client) => client.reactions.add({ channel: "C1", timestamp: "1.0", name: "eyes" }),
      { channel: "C1", timestamp: "1.0", name: "eyes" },
    ],
    [
      "reactions.remove",
      (client) => client.reactions.remove({ channel: "C1", timestamp: "1.0", name: "eyes" }),
      { channel: "C1", timestamp: "1.0", name: "eyes" },
    ],
    [
      "conversations.replies",
      (client) => client.conversations.replies({ channel: "C1", ts: "1.0", limit: 5 }),
      { channel: "C1", ts: "1.0", limit: "5" },
    ],
    [
      "conversations.history",
      (client) => client.conversations.history({ channel: "C1", limit: 5 }),
      { channel: "C1", limit: 5 },
    ],
    [
      "conversations.info",
      (client) => client.conversations.info({ channel: "C1" }),
      { channel: "C1" },
    ],
    ["users.info", (client) => client.users.info({ user: "U1" }), { user: "U1" }],
    ["auth.test", (client) => client.auth.test(), {}],
    [
      "views.open",
      (client) => client.views.open({ trigger_id: "t", view }),
      { trigger_id: "t", view },
    ],
    [
      "views.update",
      (client) => client.views.update({ view_id: "V1", view }),
      { view_id: "V1", view },
    ],
    [
      "views.publish",
      (client) => client.views.publish({ user_id: "U1", view: { type: "home", blocks: [] } }),
      { user_id: "U1", view: { type: "home", blocks: [] } },
    ],
  ])("%s sends exactly what the caller passed", async (method, send, expected) => {
    const { client, requests } = setup([jsonReply({ ok: true })]);
    await send(client);
    expect(requests.map(({ url }) => url)).toEqual([`https://slack.com/api/${method}`]);
    expect(sentBody(requests[0])).toEqual(expected);
  });
});

describe("files.uploadV2", () => {
  const UPLOAD_URL = "https://files.slack.com/upload/v1/uploadSecret";
  const started = () => jsonReply({ ok: true, upload_url: UPLOAD_URL, file_id: "F1" });
  const completed = () => jsonReply({ ok: true, files: [{ id: "F1", title: "Report" }] });

  it.each<[string, string | Blob | ArrayBuffer | Uint8Array<ArrayBuffer>]>([
    ["a string", "héllo"],
    ["a Blob", new Blob(["héllo"])],
    ["a Uint8Array", new TextEncoder().encode("héllo")],
    ["an ArrayBuffer", new TextEncoder().encode("héllo").buffer],
  ])("uploads %s in three steps", async (_name, file) => {
    const { client, requests } = setup([started(), new Response("OK - 6"), completed()]);
    const result = await client.files.uploadV2({
      filename: "report.txt",
      file,
      title: "Report",
      alt_txt: "A report",
      channel_id: "C1",
      thread_ts: "1.0",
      initial_comment: "Here",
    });
    expect(result.files).toEqual([{ id: "F1", title: "Report" }]);
    expect(requests.map(({ url }) => url)).toEqual([
      "https://slack.com/api/files.getUploadURLExternal",
      UPLOAD_URL,
      "https://slack.com/api/files.completeUploadExternal",
    ]);
    expect(sentBody(requests[0])).toEqual({
      filename: "report.txt",
      length: "6",
      alt_txt: "A report",
    });
    expect(await new Response(requests[1]?.init.body).text()).toBe("héllo");
    expect(sentBody(requests[2])).toEqual({
      files: [{ id: "F1", title: "Report" }],
      channel_id: "C1",
      thread_ts: "1.0",
      initial_comment: "Here",
    });
  });

  it("does not send the bot token to the upload URL", async () => {
    const { client, requests } = setup([started(), new Response("OK"), completed()]);
    await client.files.uploadV2({ filename: "a.txt", file: "a" });
    expect(requests[1]?.headers.has("authorization")).toBe(false);
  });

  it("stops when the upload fails, without retrying", async () => {
    const { client, requests } = setup([started(), new Response("no", { status: 500 })]);
    const error = await rejection(client.files.uploadV2({ filename: "a.txt", file: "a" }));
    expect(error).toMatchObject({ code: "E_API", method: "files.uploadV2", status: 500 });
    expect(requests).toHaveLength(2);
  });

  it("keeps the upload URL out of a network error", async () => {
    const { client } = setup([started(), new TypeError(`cannot reach ${UPLOAD_URL}`)]);
    const error = await rejection(client.files.uploadV2({ filename: "a.txt", file: "a" }));
    expect(error).toMatchObject({ code: "E_NETWORK" });
    expect(String(error)).not.toContain("uploadSecret");
  });
});

describe("token secrecy", () => {
  /** Every string reachable from a value, including non-enumerable properties and causes. */
  function allStrings(value: unknown, seen = new Set<unknown>()): string[] {
    if (typeof value === "string") return [value];
    if (typeof value !== "object" || value === null || seen.has(value)) return [];
    seen.add(value);
    return Reflect.ownKeys(value).flatMap((key) => [
      String(key),
      ...allStrings(Reflect.get(value, key), seen),
    ]);
  }

  it.each<[string, Replies, Partial<SlackClientOptions>]>([
    [
      "an API error that echoes it",
      [
        jsonReply({
          ok: false,
          error: `bad ${TOKEN}`,
          needed: TOKEN,
          provided: TOKEN,
          response_metadata: { messages: [`saw ${TOKEN}`], warnings: [TOKEN] },
        }),
      ],
      {},
    ],
    ["a network error that echoes it", [new TypeError(`bad header: Bearer ${TOKEN}`)], {}],
    [
      "a network error whose cause holds it",
      [new TypeError("failed", { cause: new Error(TOKEN) })],
      {},
    ],
    ["a body that is not a Slack response", [new Response(TOKEN)], {}],
    ["a 5xx that echoes it", [new Response(TOKEN, { status: 500 })], {}],
    ["a rate limit", [rateLimited()], { maxRetries: 0 }],
    ["a timeout", [hangUntilAborted], { timeoutMs: 5 }],
  ])("is kept by %s", async (_name, replies, options) => {
    const { client } = setup(replies, options);
    const error = await rejection(client.call("chat.postMessage", { channel: "C1" }));
    expect(isSlackError(error)).toBe(true);
    const forms = [
      String(error),
      JSON.stringify(error),
      (error as Error).message,
      (error as Error).stack ?? "",
      ...allStrings(error),
    ];
    for (const form of forms) expect(form).not.toContain(TOKEN);
  });

  it("is kept by the client itself", () => {
    const { client } = setup([]);
    expect(`${JSON.stringify(client)} ${String(client)}`).not.toContain(TOKEN);
    for (const form of allStrings(client)) expect(form).not.toContain(TOKEN);
  });
});
