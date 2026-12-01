import { vi } from "vite-plus/test";
import { SlackClient, type SlackClientOptions } from "../../src/index.js";
import { fakeFetch, jsonReply } from "./fake-fetch.js";

export const TOKEN = "xoxb-test-secret-token";

export type Replies = Parameters<typeof fakeFetch>;

/** A client with a scripted fetch and a clock that moves only when the client sleeps. */
export function setup(replies: Replies, options: Partial<SlackClientOptions> = {}) {
  const { fetch, requests } = fakeFetch(...replies);
  const clock = { now: 1_700_000_000_000 };
  const sleep = vi.fn(async (milliseconds: number) => {
    clock.now += milliseconds;
  });
  const now = () => clock.now;
  const client = new SlackClient({ token: TOKEN, fetch, sleep, now, ...options });
  return { client, requests, sleep, clock };
}

export const rateLimited = (headers: Record<string, string> = { "retry-after": "30" }) =>
  jsonReply({ ok: false, error: "ratelimited" }, { status: 429, headers });

export const hangUntilAborted = ({ signal }: RequestInit): Promise<Response> =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason as Error));
  });
