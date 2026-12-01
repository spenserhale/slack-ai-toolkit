import { describe, expect, it } from "vite-plus/test";
import { READ_METHODS, SlackCircuitOpenError, isSlackError } from "../src/index.js";
import { hangUntilAborted, rateLimited, setup } from "./helpers/client.js";
import { jsonReply, rejection, sentBody } from "./helpers/fake-fetch.js";

const ok = () => jsonReply({ ok: true });
const busy = (headers: Record<string, string> = {}) => new Response("", { status: 503, headers });
const rateLimitedWithoutHint = () => rateLimited({});

/** A reply the test sends when it chooses to. */
function deferredReply() {
  let send: (response: Response) => void = () => {};
  const response = new Promise<Response>((resolve) => {
    send = resolve;
  });
  return { reply: () => response, send };
}

/** Let everything already queued run. */
const settlePromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("rate limits", () => {
  it("waits Retry-After seconds, then retries", async () => {
    const { client, requests, sleep } = setup([rateLimited(), ok()]);
    await client.chat.postMessage({ channel: "C1", text: "hi" });
    expect(sleep.mock.calls).toEqual([[30_000]]);
    expect(requests).toHaveLength(2);
    expect(sentBody(requests[1])).toEqual(sentBody(requests[0]));
  });

  it("gives up after two retries by default", async () => {
    const { client, requests, sleep } = setup([
      rateLimited({ "retry-after": "1" }),
      rateLimited({ "retry-after": "2" }),
      rateLimited({ "retry-after": "3" }),
    ]);
    expect(await rejection(client.call("users.info"))).toMatchObject({
      name: "SlackApiError",
      code: "E_RATE_LIMIT",
      slackError: "ratelimited",
      status: 429,
      retryAfterSeconds: 3,
    });
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
    expect(requests).toHaveLength(3);
  });

  it("does not wait when maxRetries is 0", async () => {
    const { client, requests, sleep } = setup([rateLimited()], { maxRetries: 0 });
    expect(await rejection(client.call("users.info"))).toMatchObject({
      code: "E_RATE_LIMIT",
      retryAfterSeconds: 30,
    });
    expect(sleep).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
  });

  it("does not wait longer than maxWaitMs", async () => {
    const { client, sleep } = setup([rateLimited({ "retry-after": "31" })]);
    expect(await rejection(client.call("users.info"))).toMatchObject({ retryAfterSeconds: 31 });
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each([7, "7", 6.2])("reads retry_after %j from the body", async (retry_after) => {
    const reply = jsonReply({ ok: false, error: "ratelimited", retry_after }, { status: 429 });
    const { client, sleep } = setup([reply, ok()]);
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[7000]]);
  });

  it("prefers the header to the body", async () => {
    const reply = jsonReply(
      { ok: false, error: "ratelimited", retry_after: 7 },
      { status: 429, headers: { "retry-after": "2" } },
    );
    const { client, sleep } = setup([reply, ok()]);
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[2000]]);
  });

  it.each(["ratelimited", "rate_limited"])("handles %s with HTTP 200", async (slackError) => {
    const reply = jsonReply({ ok: false, error: slackError, retry_after: 2 });
    const { client, sleep } = setup([reply, ok()]);
    await client.chat.postMessage({ channel: "C1", text: "hi" });
    expect(sleep.mock.calls).toEqual([[2000]]);
  });

  it("keeps Slack's own error string", async () => {
    const { client } = setup([jsonReply({ ok: false, error: "rate_limited" })]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({
      code: "E_RATE_LIMIT",
      slackError: "rate_limited",
      status: 200,
      retryAfterSeconds: 60,
    });
  });

  it("handles a 429 whose body is not JSON", async () => {
    const reply = new Response("slow down", { status: 429, headers: { "retry-after": "4" } });
    const { client } = setup([reply], { maxRetries: 0 });
    expect(await rejection(client.call("users.info"))).toMatchObject({
      code: "E_RATE_LIMIT",
      retryAfterSeconds: 4,
    });
  });
});

describe("rate limits that do not say how long", () => {
  it.each([
    [{}, {}],
    [{ "retry-after": "" }, {}],
    [{ "retry-after": "soon" }, {}],
    [{ "retry-after": "-1" }, {}],
    [{ "retry-after": "9".repeat(400) }, {}],
    [{}, { retry_after: "soon" }],
    [{}, { retry_after: -1 }],
    [{}, { retry_after: null }],
  ])("cool down for 1 minute with headers %j and body %j", async (headers, extra) => {
    const reply = jsonReply(
      { ok: false, error: "ratelimited", ...extra },
      { status: 429, headers: headers as Record<string, string> },
    );
    const { client, sleep } = setup([reply]);
    const error = await rejection(client.call("users.info"));
    expect(error).toMatchObject({ code: "E_RATE_LIMIT", retryAfterSeconds: 60 });
    expect(sleep).not.toHaveBeenCalled();
  });

  it("cool down for 1 minute, then 5 minutes, then 5 minutes again", async () => {
    const { client, clock, requests } = setup([
      rateLimitedWithoutHint(),
      rateLimitedWithoutHint(),
      rateLimitedWithoutHint(),
      ok(),
      rateLimitedWithoutHint(),
    ]);
    const nextError = () => rejection(client.call("users.info"));
    expect(await nextError()).toMatchObject({ retryAfterSeconds: 60 });
    clock.now += 60_000;
    expect(await nextError()).toMatchObject({ retryAfterSeconds: 300 });
    clock.now += 300_000;
    expect(await nextError()).toMatchObject({ retryAfterSeconds: 300 });
    clock.now += 300_000;
    await client.call("users.info");
    expect(await nextError()).toMatchObject({ retryAfterSeconds: 60 });
    expect(requests).toHaveLength(5);
  });

  it("are waited out when maxWaitMs allows it", async () => {
    const { client, sleep } = setup([rateLimitedWithoutHint(), rateLimitedWithoutHint(), ok()], {
      maxWaitMs: 300_000,
    });
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[60_000], [300_000]]);
  });

  it("do not escalate when calls already in flight are refused too", async () => {
    const first = deferredReply();
    const second = deferredReply();
    const { client, clock } = setup([first.reply, second.reply]);
    const errors = [rejection(client.call("users.info")), rejection(client.call("users.info"))];
    first.send(rateLimitedWithoutHint());
    await settlePromises();
    clock.now += 10_000;
    second.send(rateLimitedWithoutHint());
    expect(await Promise.all(errors)).toMatchObject([
      { retryAfterSeconds: 60 },
      { retryAfterSeconds: 50 },
    ]);
  });
});

describe("an open circuit", () => {
  it("refuses calls without sending them", async () => {
    const { client, clock, requests } = setup([rateLimitedWithoutHint()]);
    await rejection(client.chat.postMessage({ channel: "C1", text: "hi" }));
    clock.now += 18_500;
    const error = await rejection(client.chat.postMessage({ channel: "C2", text: "hi" }));
    expect(error).toBeInstanceOf(SlackCircuitOpenError);
    expect(isSlackError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "SlackCircuitOpenError",
      code: "E_RATE_LIMIT",
      method: "chat.postMessage",
      status: undefined,
      retryAfterSeconds: 42,
      message: "chat.postMessage was not sent: it is rate limited, try again in 42s",
    });
    expect(requests).toHaveLength(1);
  });

  it("holds a call for a short cool-down, then sends it", async () => {
    const { client, clock, requests, sleep } = setup([rateLimited(), ok()], { maxWaitMs: 25_000 });
    await rejection(client.call("users.info"));
    clock.now += 10_000;
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[20_000]]);
    expect(requests).toHaveLength(2);
  });

  it("counts the wait as a retry", async () => {
    const replies = [rateLimited(), rateLimited({ "retry-after": "1" })];
    const { client, clock, sleep } = setup(replies, { maxRetries: 1, maxWaitMs: 25_000 });
    await rejection(client.call("users.info"));
    clock.now += 10_000;
    expect(await rejection(client.call("users.info"))).toMatchObject({ retryAfterSeconds: 1 });
    expect(sleep.mock.calls).toEqual([[20_000]]);
  });

  it("refuses at once when maxRetries is 0", async () => {
    const { client, requests, sleep } = setup([rateLimited()], { maxRetries: 0 });
    await rejection(client.call("users.info"));
    expect(await rejection(client.call("users.info"))).toBeInstanceOf(SlackCircuitOpenError);
    expect(sleep).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
  });

  it("leaves other methods and other clients alone", async () => {
    const limited = setup([rateLimitedWithoutHint(), ok()]);
    await rejection(limited.client.call("users.info"));
    await limited.client.call("conversations.info");
    expect(limited.requests).toHaveLength(2);

    const other = setup([ok()]);
    await other.client.call("users.info");
    expect(other.requests).toHaveLength(1);
  });

  it("stays open when a call sent earlier succeeds", async () => {
    const early = deferredReply();
    const { client, requests } = setup([early.reply, rateLimitedWithoutHint()]);
    const earlyCall = client.call("users.info");
    await rejection(client.call("users.info"));
    early.send(ok());
    await earlyCall;
    expect(await rejection(client.call("users.info"))).toBeInstanceOf(SlackCircuitOpenError);
    expect(requests).toHaveLength(2);
  });

  it("stays open longer when a call sent earlier is told to wait longer", async () => {
    const early = deferredReply();
    const { client } = setup([early.reply, rateLimited()], { maxRetries: 0 });
    const earlyError = rejection(client.call("users.info"));
    await rejection(client.call("users.info"));
    early.send(rateLimited({ "retry-after": "45" }));
    expect(await earlyError).toMatchObject({ retryAfterSeconds: 45 });
    expect(await rejection(client.call("users.info"))).toMatchObject({ retryAfterSeconds: 45 });
  });

  it("is not shortened when a call sent earlier is told to wait less", async () => {
    const early = deferredReply();
    const { client } = setup([early.reply, rateLimited()], { maxRetries: 0 });
    const earlyError = rejection(client.call("users.info"));
    await rejection(client.call("users.info"));
    early.send(rateLimited({ "retry-after": "2" }));
    expect(await earlyError).toMatchObject({ retryAfterSeconds: 30 });
  });

  it("sends after the wait even when the timer fires early", async () => {
    const { client, clock, requests } = setup([rateLimited(), ok()], {
      maxRetries: 1,
      sleep: async (milliseconds) => {
        clock.now += milliseconds - 1;
      },
    });
    await client.call("users.info");
    expect(requests).toHaveLength(2);
  });
});

describe("the probe after a cool-down", () => {
  /** A client whose circuit for users.info has just cooled down. */
  async function cooledDown(replies: Parameters<typeof setup>[0], options = { maxRetries: 0 }) {
    const harness = setup([rateLimitedWithoutHint(), ...replies], options);
    await rejection(harness.client.call("users.info"));
    harness.clock.now += 60_000;
    return harness;
  }

  it("is one call, and the rest follow once it succeeds", async () => {
    const probe = deferredReply();
    const { client, requests } = await cooledDown([probe.reply, ok(), ok()]);
    const probing = client.call("users.info");
    expect(await rejection(client.call("users.info"))).toMatchObject({
      name: "SlackCircuitOpenError",
      code: "E_RATE_LIMIT",
      retryAfterSeconds: 1,
    });
    expect(requests).toHaveLength(2);
    probe.send(ok());
    await probing;
    await Promise.all([client.call("users.info"), client.call("users.info")]);
    expect(requests).toHaveLength(4);
  });

  it("makes other calls wait a second when they may", async () => {
    const probe = deferredReply();
    const { client, requests, sleep } = await cooledDown([probe.reply, ok()], { maxRetries: 1 });
    sleep.mockImplementationOnce(async () => {
      probe.send(ok());
      await settlePromises();
    });
    await Promise.all([client.call("users.info"), client.call("users.info")]);
    expect(sleep.mock.calls).toEqual([[1000]]);
    expect(requests).toHaveLength(3);
  });

  it("opens the circuit again when it is refused", async () => {
    const { client, requests } = await cooledDown([rateLimitedWithoutHint()]);
    expect(await rejection(client.call("users.info"))).toMatchObject({
      name: "SlackApiError",
      retryAfterSeconds: 300,
    });
    expect(await rejection(client.call("users.info"))).toMatchObject({
      name: "SlackCircuitOpenError",
      retryAfterSeconds: 300,
    });
    expect(requests).toHaveLength(2);
  });

  it("is replaced after a second when it never answers", async () => {
    const lost = deferredReply();
    const { client, clock, requests } = await cooledDown([lost.reply, ok(), ok()]);
    void client.call("users.info");
    clock.now += 999;
    expect(await rejection(client.call("users.info"))).toBeInstanceOf(SlackCircuitOpenError);
    clock.now += 1;
    await client.call("users.info");
    await client.call("users.info");
    expect(requests).toHaveLength(4);
  });

  it("does not count once another probe has replaced it", async () => {
    const slow = deferredReply();
    const { client, clock } = await cooledDown([slow.reply, rateLimitedWithoutHint()]);
    const slowCall = client.call("users.info");
    clock.now += 1000;
    expect(await rejection(client.call("users.info"))).toMatchObject({ retryAfterSeconds: 300 });
    slow.send(ok());
    await slowCall;
    expect(await rejection(client.call("users.info"))).toMatchObject({ retryAfterSeconds: 300 });
  });

  it("does not block later calls when its request throws", async () => {
    const replies = [new TypeError("connection reset"), ok()];
    const { client, requests } = await cooledDown(replies);
    expect(await rejection(client.call("users.info"))).toMatchObject({ code: "E_NETWORK" });
    await client.call("users.info");
    expect(requests).toHaveLength(3);
  });
});

describe("reads after a 5xx", () => {
  it("lists exactly the methods that are safe to repeat", () => {
    expect([...READ_METHODS].sort()).toEqual([
      "auth.test",
      "chat.getPermalink",
      "conversations.history",
      "conversations.info",
      "conversations.list",
      "conversations.members",
      "conversations.replies",
      "files.info",
      "files.list",
      "reactions.get",
      "reactions.list",
      "team.info",
      "users.conversations",
      "users.info",
      "users.list",
      "users.lookupByEmail",
    ]);
  });

  it.each([...READ_METHODS])("retries %s after a brief wait", async (method) => {
    const { client, requests, sleep } = setup([busy(), busy(), ok()]);
    await client.call(method);
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
    expect(requests).toHaveLength(3);
  });

  it.each(["internal_error", "fatal_error", "service_unavailable"])(
    "treats %s as a 5xx",
    async (slackError) => {
      const { client, sleep } = setup([jsonReply({ ok: false, error: slackError }), ok()]);
      await client.call("users.info");
      expect(sleep.mock.calls).toEqual([[1000]]);
    },
  );

  it("covers a plain 500", async () => {
    const { client, sleep } = setup([new Response("", { status: 500 }), ok()]);
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[1000]]);
  });

  it("waits as long as Slack asks", async () => {
    const { client, sleep } = setup([busy({ "retry-after": "9" }), ok()]);
    await client.call("users.info");
    expect(sleep.mock.calls).toEqual([[9000]]);
  });

  it("gives up after two retries by default", async () => {
    const { client, requests } = setup([busy(), busy(), busy()]);
    expect(await rejection(client.call("users.info"))).toMatchObject({
      code: "E_API",
      status: 503,
    });
    expect(requests).toHaveLength(3);
  });

  it.each([{ maxRetries: 0 }, { maxWaitMs: 999 }])("does not retry with %j", async (options) => {
    const { client, requests, sleep } = setup([busy()], options);
    expect(await rejection(client.call("users.info"))).toMatchObject({
      code: "E_API",
      status: 503,
    });
    expect(requests).toHaveLength(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry a network error or a timeout", async () => {
    const network = setup([new TypeError("connection reset")]);
    expect(await rejection(network.client.call("users.info"))).toMatchObject({ code: "E_NETWORK" });
    expect(network.requests).toHaveLength(1);

    const timeout = setup([hangUntilAborted], { timeoutMs: 5 });
    expect(await rejection(timeout.client.call("users.info"))).toMatchObject({ code: "E_TIMEOUT" });
    expect(timeout.requests).toHaveLength(1);
  });
});

describe("writes after a failure", () => {
  it.each([
    "chat.postMessage",
    "chat.postEphemeral",
    "chat.update",
    "chat.delete",
    "reactions.add",
    "reactions.remove",
    "views.open",
    "views.update",
    "views.publish",
    "files.getUploadURLExternal",
    "files.completeUploadExternal",
    "some.futureMethod",
  ])("does not retry %s after a 5xx", async (method) => {
    const { client, requests, sleep } = setup([busy()]);
    expect(await rejection(client.call(method))).toMatchObject({ code: "E_API", status: 503 });
    expect(requests).toHaveLength(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry after internal_error, which may have partly worked", async () => {
    const { client, requests } = setup([jsonReply({ ok: false, error: "internal_error" })]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({
      name: "SlackApiError",
      slackError: "internal_error",
    });
    expect(requests).toHaveLength(1);
  });

  it("does not retry after a network error", async () => {
    const { client, requests } = setup([new TypeError("connection reset")]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({ code: "E_NETWORK" });
    expect(requests).toHaveLength(1);
  });

  it("keeps a wait Slack asked for", async () => {
    const { client } = setup([busy({ "retry-after": "9" })]);
    expect(await rejection(client.call("chat.postMessage"))).toMatchObject({
      status: 503,
      retryAfterSeconds: 9,
    });
  });
});

describe("repeated failures", () => {
  type Harness = ReturnType<typeof setup>;

  async function post({ client }: Harness, times = 1) {
    let error: unknown;
    for (let count = 0; count < times; count++) {
      error = await rejection(client.call("chat.postMessage"));
    }
    return error;
  }

  it.each<[string, () => Response | Error | typeof hangUntilAborted]>([
    ["a 5xx", () => busy()],
    ["internal_error", () => jsonReply({ ok: false, error: "internal_error" })],
    ["a network error", () => new TypeError("connection reset")],
    ["a timeout", () => hangUntilAborted],
  ])("open the circuit after five of %s in a row", async (_name, failure) => {
    const harness = setup([failure(), failure(), failure(), failure(), failure()], {
      timeoutMs: 5,
    });
    expect(await post(harness, 5)).not.toBeInstanceOf(SlackCircuitOpenError);
    const error = await post(harness);
    expect(error).toMatchObject({
      name: "SlackCircuitOpenError",
      code: "E_API",
      retryAfterSeconds: 60,
      message: "chat.postMessage was not sent: it keeps failing, try again in 60s",
    });
    expect(harness.requests).toHaveLength(5);
  });

  it("cool down for 1 minute, then 5 minutes, then close on success", async () => {
    const harness = setup([busy(), busy(), busy(), busy(), busy(), busy(), ok(), busy()]);
    const { client, clock, requests } = harness;
    await post(harness, 5);
    clock.now += 60_000;
    expect(await post(harness)).toMatchObject({ status: 503 });
    expect(await post(harness)).toMatchObject({ retryAfterSeconds: 300 });
    clock.now += 300_000;
    await client.call("chat.postMessage");
    expect(await post(harness)).toMatchObject({ status: 503 });
    expect(requests).toHaveLength(8);
  });

  it.each([
    ["a success", ok],
    ["a refused call", () => jsonReply({ ok: false, error: "not_in_channel" })],
  ])("start over after %s", async (_name, healthy) => {
    const replies = [busy(), busy(), busy(), busy(), healthy(), busy(), busy(), busy(), busy()];
    const harness = setup(replies);
    await post(harness, 4);
    await harness.client.call("chat.postMessage").catch(() => {});
    expect(await post(harness, 4)).toMatchObject({ status: 503 });
    expect(harness.requests).toHaveLength(9);
  });

  it("cool down for as long as Slack asks", async () => {
    const harness = setup([busy(), busy(), busy(), busy(), busy({ "retry-after": "90" })]);
    await post(harness, 5);
    expect(await post(harness)).toMatchObject({ retryAfterSeconds: 90 });
  });

  it("start over after a rate limit", async () => {
    const limited = rateLimited({ "retry-after": "0" });
    const replies = [busy(), busy(), busy(), busy(), limited, busy(), busy()];
    const harness = setup(replies);
    await post(harness, 4);
    expect(await post(harness)).toMatchObject({ status: 503 });
    expect(await post(harness)).toMatchObject({ status: 503 });
    expect(harness.requests).toHaveLength(7);
  });

  it("report the last real failure, not the open circuit, to the call that saw it", async () => {
    const replies = [busy(), busy(), busy(), busy(), busy()];
    const { client, requests, sleep } = setup(replies);
    await rejection(client.call("users.info"));
    expect(await rejection(client.call("users.info"))).toMatchObject({
      code: "E_API",
      status: 503,
    });
    expect(sleep.mock.calls).toEqual([[1000], [2000], [1000]]);
    expect(requests).toHaveLength(5);
  });
});
