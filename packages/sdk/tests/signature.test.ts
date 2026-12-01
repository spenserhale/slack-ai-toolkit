import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { signSlackRequest, verifySlackSignature } from "../src/index.js";
import { SLACK_EXAMPLE } from "./fixtures/requests.js";
import { rejection } from "./helpers/fake-fetch.js";

const exampleTime = Number(SLACK_EXAMPLE.timestamp) * 1000;
const now = () => exampleTime;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("verifySlackSignature", () => {
  it("accepts Slack's documented example", async () => {
    expect(await verifySlackSignature({ ...SLACK_EXAMPLE, now })).toBe(true);
  });

  it("rejects a changed body", async () => {
    const body = `${SLACK_EXAMPLE.body}&text=changed`;
    expect(await verifySlackSignature({ ...SLACK_EXAMPLE, body, now })).toBe(false);
  });

  it("rejects a wrong secret", async () => {
    const signingSecret = "8f742231b10e8888abcd99yyyzzz85a6";
    expect(await verifySlackSignature({ ...SLACK_EXAMPLE, signingSecret, now })).toBe(false);
  });

  it("rejects a timestamp that does not match the signed one", async () => {
    const timestamp = String(Number(SLACK_EXAMPLE.timestamp) + 1);
    expect(await verifySlackSignature({ ...SLACK_EXAMPLE, timestamp, now })).toBe(false);
  });

  it.each([
    ["exactly 5 minutes old", 300, true],
    ["older than 5 minutes", 301, false],
    ["exactly 5 minutes ahead", -300, true],
    ["more than 5 minutes ahead", -301, false],
  ])("handles a timestamp %s", async (_name, ageSeconds, expected) => {
    const result = await verifySlackSignature({
      ...SLACK_EXAMPLE,
      now: () => exampleTime + ageSeconds * 1000,
    });
    expect(result).toBe(expected);
  });

  it("uses a custom window", async () => {
    const oneMinuteLater = () => exampleTime + 60_000;
    const options = { ...SLACK_EXAMPLE, now: oneMinuteLater };
    expect(await verifySlackSignature({ ...options, toleranceSeconds: 30 })).toBe(false);
    expect(await verifySlackSignature({ ...options, toleranceSeconds: 60 })).toBe(true);
  });

  it.each(["", "soon", "1531420618.5", "-1531420618", "1531420618abc", "0x5b4797ca"])(
    "rejects the malformed timestamp %j",
    async (timestamp) => {
      expect(await verifySlackSignature({ ...SLACK_EXAMPLE, timestamp, now })).toBe(false);
    },
  );

  const hex = SLACK_EXAMPLE.signature.slice(3);
  it.each([
    ["empty", ""],
    ["missing v0=", hex],
    ["a different version", `v1=${hex}`],
    ["only the prefix", "v0="],
    ["odd-length hex", `v0=${hex.slice(1)}`],
    ["non-hex", `v0=${"z".repeat(64)}`],
    ["too short", `v0=${hex.slice(2)}`],
    ["too long", `v0=${hex}00`],
    ["trailing text", `${SLACK_EXAMPLE.signature}\n`],
  ])("rejects a signature that is %s without doing any crypto", async (_name, signature) => {
    const importKey = vi.spyOn(crypto.subtle, "importKey");
    const verify = vi.spyOn(crypto.subtle, "verify");
    expect(await verifySlackSignature({ ...SLACK_EXAMPLE, signature, now })).toBe(false);
    expect(importKey).not.toHaveBeenCalled();
    expect(verify).not.toHaveBeenCalled();
  });

  it.each(["", undefined])("throws E_CONFIG for the signing secret %j", async (secret) => {
    const signingSecret = secret as string;
    const error = await rejection(verifySlackSignature({ ...SLACK_EXAMPLE, signingSecret, now }));
    expect(error).toMatchObject({ code: "E_CONFIG" });
  });
});

describe("signSlackRequest", () => {
  it("produces Slack's documented signature", async () => {
    const headers = await signSlackRequest(
      SLACK_EXAMPLE.signingSecret,
      SLACK_EXAMPLE.body,
      Number(SLACK_EXAMPLE.timestamp),
    );
    expect(headers).toEqual({
      "x-slack-request-timestamp": SLACK_EXAMPLE.timestamp,
      "x-slack-signature": SLACK_EXAMPLE.signature,
    });
  });

  it("round-trips with non-ASCII text and the current time", async () => {
    const body = JSON.stringify({ text: "naïve café 🎉" });
    const headers = await signSlackRequest("secret", body);
    const isVerified = await verifySlackSignature({
      signingSecret: "secret",
      timestamp: headers["x-slack-request-timestamp"],
      signature: headers["x-slack-signature"],
      body,
    });
    expect(isVerified).toBe(true);
  });

  it("throws E_CONFIG for an empty secret", async () => {
    expect(await rejection(signSlackRequest("", "body"))).toMatchObject({ code: "E_CONFIG" });
  });
});
