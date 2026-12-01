import { describe, expect, it } from "vite-plus/test";
import { postWebhook, respond } from "../src/index.js";
import { fakeFetch, jsonReply, rejection, sentBody } from "./helpers/fake-fetch.js";

const RESPONSE_URL = "https://hooks.slack.com/actions/T1/2/responseSecret";
const WEBHOOK_URL = "https://hooks.slack.com/services/T1/B1/webhookSecret";

describe.each([
  ["respond", respond, RESPONSE_URL],
  ["postWebhook", postWebhook, WEBHOOK_URL],
] as const)("%s", (_name, send, url) => {
  it("posts JSON to the URL", async () => {
    const { fetch, requests } = fakeFetch(new Response("ok"));
    await send(url, { text: "hi" }, { fetch });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe(url);
    expect(requests[0]?.init).toMatchObject({ method: "POST", redirect: "manual" });
    expect(requests[0]?.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(sentBody(requests[0])).toEqual({ text: "hi" });
  });

  it.each([
    "https://example.com/services/x",
    "http://hooks.slack.com/services/x",
    "https://hooks.slack.com.example.com/x",
    "https://hooks.slack.com@example.com/x",
    "https://hooks.slack.com:8443/x",
    "https://hooks.slack.com",
    "https://user@hooks.slack.com/x",
    " https://hooks.slack.com/x",
    "",
  ])("refuses %j without sending anything", async (badUrl) => {
    const { fetch, requests } = fakeFetch();
    const error = await rejection(send(badUrl, { text: "hi" }, { fetch }));
    expect(error).toMatchObject({ code: "E_VALIDATION" });
    expect(requests).toHaveLength(0);
  });

  it("does not follow a redirect", async () => {
    const { fetch, requests } = fakeFetch(
      new Response(null, { status: 302, headers: { location: "https://example.com/" } }),
    );
    const error = await rejection(send(url, { text: "hi" }, { fetch }));
    expect(error).toMatchObject({ code: "E_API", status: 302 });
    expect(requests).toHaveLength(1);
  });

  it.each([
    [400, "no_text", "E_API"],
    [403, "action_prohibited", "E_API"],
    [404, "channel_not_found", "E_NOT_FOUND"],
    [400, "user_not_found", "E_NOT_FOUND"],
  ])("maps HTTP %d %s to %s", async (status, text, code) => {
    const { fetch } = fakeFetch(new Response(text, { status }));
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code, status, slackError: text });
  });

  it("reads a JSON failure sent with HTTP 200", async () => {
    const { fetch } = fakeFetch(jsonReply({ ok: false, error: "invalid_blocks" }));
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code: "E_API", slackError: "invalid_blocks" });
  });

  it("accepts a JSON success", async () => {
    const { fetch } = fakeFetch(jsonReply({ ok: true }));
    await expect(send(url, {}, { fetch })).resolves.toBeUndefined();
  });

  it("reports a 429 with its wait", async () => {
    const { fetch, requests } = fakeFetch(
      new Response("", { status: 429, headers: { "retry-after": "7" } }),
    );
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code: "E_RATE_LIMIT", retryAfterSeconds: 7 });
    expect(requests).toHaveLength(1);
  });

  it("maps a 429 to E_RATE_LIMIT whatever its error string", async () => {
    const { fetch } = fakeFetch(new Response("rollup_error", { status: 429 }));
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code: "E_RATE_LIMIT", slackError: "rollup_error" });
  });

  it("does not echo an unexpected response body", async () => {
    const { fetch } = fakeFetch(new Response("<html>personal data</html>", { status: 500 }));
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code: "E_API", status: 500 });
    expect(String(error)).not.toContain("personal data");
  });

  it("keeps the URL out of a network error", async () => {
    const path = new URL(url).pathname;
    const { fetch } = fakeFetch(new TypeError(`cannot reach ${url} (path ${path})`));
    const error = await rejection(send(url, {}, { fetch }));
    expect(error).toMatchObject({ code: "E_NETWORK" });
    expect(`${String(error)} ${JSON.stringify(error)}`).not.toContain("Secret");
  });

  it("times out", async () => {
    const { fetch } = fakeFetch(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason as Error));
        }),
    );
    const error = await rejection(send(url, {}, { fetch, timeoutMs: 5 }));
    expect(error).toMatchObject({ code: "E_TIMEOUT" });
  });
});

describe("respond", () => {
  it("sends the response options", async () => {
    const { fetch, requests } = fakeFetch(new Response("ok"));
    const message = {
      response_type: "in_channel",
      replace_original: false,
      delete_original: true,
      thread_ts: "1.0",
    } as const;
    await respond(RESPONSE_URL, message, { fetch });
    expect(sentBody(requests[0])).toEqual(message);
  });
});
