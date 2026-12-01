import { describe, expect, it } from "vite-plus/test";
import {
  LIMITS,
  type OptionObject,
  actions,
  button,
  context,
  divider,
  header,
  input,
  messageBlocks,
  plain_text_input,
  section,
  static_select,
  truncate,
  viewBlocks,
} from "../src/index.js";

const chars = (length: number) => "x".repeat(length);
const times = <Item>(count: number, item: Item) => Array.from({ length: count }, () => item);
const plain = (text: string) => ({ type: "plain_text" as const, text });
const option = (overrides: Partial<OptionObject> = {}): OptionObject => ({
  text: plain("One"),
  value: "1",
  ...overrides,
});
const confirm = (overrides: object = {}) => ({
  title: plain("Title"),
  text: plain("Text"),
  confirm: plain("Yes"),
  deny: plain("No"),
  ...overrides,
});

describe("builders", () => {
  it("builds each block and element as a plain object", () => {
    expect(section({ text: "*hi*", block_id: "b" })).toEqual({
      type: "section",
      text: { type: "mrkdwn", text: "*hi*" },
      block_id: "b",
    });
    expect(section({ fields: ["a", plain("b")] })).toEqual({
      type: "section",
      fields: [{ type: "mrkdwn", text: "a" }, plain("b")],
    });
    const image = { type: "image", image_url: "https://example.com/a.png", alt_text: "a" };
    expect(context({ elements: ["a", plain("b"), image] })).toEqual({
      type: "context",
      elements: [{ type: "mrkdwn", text: "a" }, plain("b"), image],
    });
    const approve = button({ text: "Approve", action_id: "approve", value: "1", style: "primary" });
    expect(approve).toEqual({
      type: "button",
      text: plain("Approve"),
      action_id: "approve",
      value: "1",
      style: "primary",
    });
    expect(actions({ elements: [approve] })).toEqual({ type: "actions", elements: [approve] });
    expect(divider()).toEqual({ type: "divider" });
    expect(header({ text: "Hello" })).toEqual({ type: "header", text: plain("Hello") });
    expect(
      input({
        label: "Name",
        hint: "Yours",
        element: plain_text_input({ action_id: "name", placeholder: "Ada" }),
      }),
    ).toEqual({
      type: "input",
      label: plain("Name"),
      hint: plain("Yours"),
      element: { type: "plain_text_input", action_id: "name", placeholder: plain("Ada") },
    });
    expect(static_select({ options: [option()], placeholder: "Pick" })).toEqual({
      type: "static_select",
      options: [option()],
      placeholder: plain("Pick"),
    });
  });

  // Each row: what is limited, the documented limit, and a build that uses `size` of it.
  it.each<[string, number, (size: number) => unknown]>([
    ["section text", 3000, (size) => section({ text: chars(size) })],
    ["section text object", 3000, (size) => section({ text: plain(chars(size)) })],
    ["section fields", 10, (size) => section({ fields: times(size, "f") })],
    ["section field text", 2000, (size) => section({ fields: [chars(size)] })],
    ["section block_id", 255, (size) => section({ text: "t", block_id: chars(size) })],
    ["context elements", 10, (size) => context({ elements: times(size, "e") })],
    ["context text", 3000, (size) => context({ elements: [chars(size)] })],
    ["context block_id", 255, (size) => context({ elements: ["e"], block_id: chars(size) })],
    ["actions elements", 25, (size) => actions({ elements: times(size, button({ text: "b" })) })],
    ["actions block_id", 255, (size) => actions({ elements: [], block_id: chars(size) })],
    ["divider block_id", 255, (size) => divider({ block_id: chars(size) })],
    ["header text", 150, (size) => header({ text: chars(size) })],
    ["header block_id", 255, (size) => header({ text: "t", block_id: chars(size) })],
    ["input label", 2000, (size) => input({ label: chars(size), element: plain_text_input() })],
    [
      "input hint",
      2000,
      (size) => input({ label: "l", hint: chars(size), element: plain_text_input() }),
    ],
    [
      "input block_id",
      255,
      (size) => input({ label: "l", block_id: chars(size), element: plain_text_input() }),
    ],
    ["button text", 75, (size) => button({ text: chars(size) })],
    ["button action_id", 255, (size) => button({ text: "b", action_id: chars(size) })],
    ["button value", 2000, (size) => button({ text: "b", value: chars(size) })],
    ["button url", 3000, (size) => button({ text: "b", url: chars(size) })],
    [
      "button accessibility_label",
      75,
      (size) => button({ text: "b", accessibility_label: chars(size) }),
    ],
    [
      "confirm title",
      100,
      (size) => button({ text: "b", confirm: confirm({ title: plain(chars(size)) }) }),
    ],
    [
      "confirm text",
      300,
      (size) => button({ text: "b", confirm: confirm({ text: plain(chars(size)) }) }),
    ],
    [
      "confirm button",
      30,
      (size) => button({ text: "b", confirm: confirm({ confirm: plain(chars(size)) }) }),
    ],
    [
      "deny button",
      30,
      (size) =>
        static_select({
          options: [option()],
          confirm: confirm({ deny: plain(chars(size)) }),
        }),
    ],
    ["select options", 100, (size) => static_select({ options: times(size, option()) })],
    [
      "select option_groups",
      100,
      (size) =>
        static_select({ option_groups: times(size, { label: plain("g"), options: [option()] }) }),
    ],
    [
      "options in a group",
      100,
      (size) =>
        static_select({
          option_groups: [{ label: plain("g"), options: times(size, option()) }],
        }),
    ],
    [
      "option group label",
      75,
      (size) =>
        static_select({ option_groups: [{ label: plain(chars(size)), options: [option()] }] }),
    ],
    [
      "option text",
      75,
      (size) => static_select({ options: [option({ text: plain(chars(size)) })] }),
    ],
    ["option value", 150, (size) => static_select({ options: [option({ value: chars(size) })] })],
    [
      "option description",
      75,
      (size) => static_select({ options: [option({ description: plain(chars(size)) })] }),
    ],
    [
      "initial_option value",
      150,
      (size) =>
        static_select({ options: [option()], initial_option: option({ value: chars(size) }) }),
    ],
    [
      "select action_id",
      255,
      (size) => static_select({ options: [option()], action_id: chars(size) }),
    ],
    [
      "select placeholder",
      150,
      (size) => static_select({ options: [option()], placeholder: chars(size) }),
    ],
    ["plain_text_input action_id", 255, (size) => plain_text_input({ action_id: chars(size) })],
    ["plain_text_input placeholder", 150, (size) => plain_text_input({ placeholder: chars(size) })],
    ["plain_text_input min_length", 3000, (size) => plain_text_input({ min_length: size })],
    ["plain_text_input max_length", 3000, (size) => plain_text_input({ max_length: size })],
    ["blocks per message", 50, (size) => messageBlocks(times(size, divider()))],
    ["blocks per view", 100, (size) => viewBlocks(times(size, divider()))],
  ])("limits %s to %d", (_name, limit, build) => {
    expect(() => build(limit)).not.toThrow();
    expect(() => build(limit + 1)).toThrowError(expect.objectContaining({ code: "E_VALIDATION" }));
  });

  it.each<[string, () => unknown]>([
    ["a section with no text or fields", () => section({})],
    ["a section with no text and empty fields", () => section({ fields: [] })],
    ["empty section text", () => section({ text: "" })],
    ["empty button text", () => button({ text: "" })],
    ["a select with no options", () => static_select({})],
    [
      "a select with both kinds of options",
      () => static_select({ options: [option()], option_groups: [] }),
    ],
    ["a max_length of 0", () => plain_text_input({ max_length: 0 })],
    ["a negative min_length", () => plain_text_input({ min_length: -1 })],
  ])("rejects %s", (_name, build) => {
    expect(build).toThrowError(expect.objectContaining({ code: "E_VALIDATION" }));
  });

  it("names the field that is wrong", () => {
    expect(() => section({ fields: ["ok", chars(2001)] })).toThrowError(
      "section.fields[1] is 2001 characters long, and the limit is 2000",
    );
  });

  it("does not echo the text in the error", () => {
    expect(() => header({ text: `${chars(150)}secret` })).toThrowError(
      expect.objectContaining({ message: expect.not.stringContaining("secret") }),
    );
  });
});

describe("truncate", () => {
  it("leaves short text alone", () => {
    expect(truncate("hello", 5)).toBe("hello");
  });

  it("cuts long text to the limit", () => {
    expect(truncate("hello!", 5)).toBe("hell…");
    expect(truncate("hello", 1)).toBe("…");
    expect(() => header({ text: truncate(chars(500), LIMITS.headerText) })).not.toThrow();
  });

  it("never splits a surrogate pair", () => {
    expect(truncate("ab🎉cd", 4)).toBe("ab…");
    expect(truncate("ab🎉cd", 5)).toBe("ab🎉…");
  });

  it.each([0, -1, 1.5])("rejects a limit of %d", (max) => {
    expect(() => truncate("hello", max)).toThrowError(
      expect.objectContaining({ code: "E_VALIDATION" }),
    );
  });
});
