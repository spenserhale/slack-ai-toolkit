import { describe, expect, it } from "vite-plus/test";
import {
  type SlackEvent,
  botUserId,
  isEventType,
  isFromBot,
  stripMention,
  threadTs,
} from "../src/index.js";

describe("botUserId", () => {
  it("reads the bot authorization", () => {
    const authorizations = [
      { user_id: "UHUMAN", is_bot: false },
      { user_id: "UBOT", is_bot: true },
    ];
    expect(botUserId({ authorizations })).toBe("UBOT");
  });

  it("is undefined without a bot authorization", () => {
    expect(botUserId({})).toBeUndefined();
    expect(botUserId({ authorizations: [] })).toBeUndefined();
    expect(botUserId({ authorizations: [{ user_id: "UHUMAN", is_bot: false }] })).toBeUndefined();
  });
});

describe("stripMention", () => {
  it.each([
    ["<@UBOT> hello", "hello"],
    ["  <@UBOT>   hello  ", "hello"],
    ["what is this, <@UBOT>?", "what is this, ?"],
    ["<@UBOT|helper> hello", "hello"],
    ["<@UBOT> ask <@UBOT>", "ask"],
    ["<@UOTHER> hello <@UBOT>", "<@UOTHER> hello"],
    ["<@UBOT2> hello", "<@UBOT2> hello"],
    ["<@UBOT>", ""],
  ])("removes the given user from %j", (text, expected) => {
    expect(stripMention(text, "UBOT")).toBe(expected);
  });

  it.each([
    ["<@UBOT> hello", "hello"],
    ["  <@UBOT|helper> hello", "hello"],
    ["<@UBOT> <@UOTHER> hello", "<@UOTHER> hello"],
    ["hello <@UBOT>", "hello <@UBOT>"],
  ])("removes one leading mention from %j without a user ID", (text, expected) => {
    expect(stripMention(text)).toBe(expected);
  });

  it("treats the user ID as text, not a pattern", () => {
    expect(stripMention("<@UBOT> hello", "U.*")).toBe("<@UBOT> hello");
  });
});

describe("threadTs", () => {
  it("prefers thread_ts", () => {
    expect(threadTs({ ts: "2.0", thread_ts: "1.0" })).toBe("1.0");
    expect(threadTs({ ts: "2.0" })).toBe("2.0");
  });
});

describe("isFromBot", () => {
  const message = { type: "message", channel: "C1", ts: "1.0", event_ts: "1.0" } as const;

  it.each<[string, SlackEvent, boolean]>([
    ["a bot_id", { ...message, bot_id: "B1" }, true],
    ["the bot_message subtype", { ...message, subtype: "bot_message" }, true],
    ["another subtype", { ...message, subtype: "channel_join" }, false],
    ["neither", message, false],
    ["no such fields", { type: "team_join" }, false],
  ])("handles an event with %s", (_name, event, expected) => {
    expect(isFromBot(event)).toBe(expected);
  });
});

describe("isEventType", () => {
  it("narrows to the event's own type", () => {
    const event: SlackEvent = {
      type: "app_mention",
      text: "hi",
      ts: "1.0",
      channel: "C1",
      event_ts: "1.0",
    };
    expect(isEventType(event, "message")).toBe(false);
    if (!isEventType(event, "app_mention")) throw new Error("Expected an app_mention");
    const text: string = event.text;
    expect(text).toBe("hi");
  });
});
