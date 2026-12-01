import type { FetchFunction } from "../../src/index.js";

export interface RecordedRequest {
  url: string;
  init: RequestInit;
  headers: Headers;
}

export interface FakeFetch {
  fetch: FetchFunction;
  requests: RecordedRequest[];
}

type Reply = Response | Error | ((init: RequestInit) => Promise<Response>);

/** A scripted fetch: each call takes the next reply, and an unscripted call fails the test. */
export function fakeFetch(...replies: Reply[]): FakeFetch {
  const requests: RecordedRequest[] = [];
  return {
    requests,
    fetch: async (url, init) => {
      requests.push({ url, init, headers: new Headers(init.headers) });
      const reply = replies.shift();
      if (reply === undefined) throw new Error(`Unexpected request to ${url}`);
      if (reply instanceof Error) throw reply;
      return typeof reply === "function" ? reply(init) : reply;
    },
  };
}

export function jsonReply(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

/** The request body, decoded by its content type. */
export function sentBody(request: RecordedRequest | undefined): Record<string, unknown> {
  const body = request?.init.body;
  if (typeof body !== "string") throw new Error("Expected a string body");
  return request?.headers.get("content-type")?.startsWith("application/json")
    ? (JSON.parse(body) as Record<string, unknown>)
    : Object.fromEntries(new URLSearchParams(body));
}

/** Await a promise that must reject, and return what it rejected with. */
export async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected the promise to reject");
}
