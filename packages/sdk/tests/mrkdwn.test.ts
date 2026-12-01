import { describe, expect, it } from "vite-plus/test";
import { channelMention, date, escapeMrkdwn, link, userMention } from "../src/index.js";

describe("escapeMrkdwn", () => {
  it("escapes the three control characters", () => {
    expect(escapeMrkdwn("a & b < c > d")).toBe("a &amp; b &lt; c &gt; d");
  });

  it("escapes text that already looks escaped", () => {
    expect(escapeMrkdwn("&lt;!channel>")).toBe("&amp;lt;!channel&gt;");
  });

  it("leaves other characters alone", () => {
    expect(escapeMrkdwn("*bold* \"quoted\" 'it' | ^")).toBe("*bold* \"quoted\" 'it' | ^");
  });
});

describe("mentions", () => {
  it("formats users and channels", () => {
    expect(userMention("U1")).toBe("<@U1>");
    expect(channelMention("C1")).toBe("<#C1>");
  });
});

describe("link", () => {
  it("escapes the label", () => {
    expect(link("https://example.com/?a=1&b=2", "a <b> & c")).toBe(
      "<https://example.com/?a=1&b=2|a &lt;b&gt; &amp; c>",
    );
  });

  it("keeps the URL from ending the link early", () => {
    expect(link("https://example.com/><!channel>|x", "label")).toBe(
      "<https://example.com/%3E%3C!channel%3E%7Cx|label>",
    );
  });
});

describe("date", () => {
  it("formats Slack's documented example", () => {
    expect(date(1392734382, "{date} at {time}", "February 18th, 2014 at 6:39 AM PST")).toBe(
      "<!date^1392734382^{date} at {time}|February 18th, 2014 at 6:39 AM PST>",
    );
  });

  it("escapes the format and the fallback", () => {
    expect(date(1, "<{date}>", "a > b")).toBe("<!date^1^&lt;{date}&gt;|a &gt; b>");
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects %d seconds", (seconds) => {
    expect(() => date(seconds, "{date}", "x")).toThrowError(
      expect.objectContaining({ code: "E_VALIDATION" }),
    );
  });
});
