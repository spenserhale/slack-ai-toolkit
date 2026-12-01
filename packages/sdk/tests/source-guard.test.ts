import { describe, expect, it } from "vite-plus/test";

// Read through Vite rather than the filesystem, so this also runs inside workerd.
const sources = import.meta.glob<string>("../src/**/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

const FORBIDDEN: [string, RegExp][] = [
  ["a node: import", /\bnode:/],
  ["Buffer", /\bBuffer\b/],
  ["process", /\bprocess\./],
  ["require", /\brequire\s*\(/],
  ["a Bun global", /\bBun\./],
  ["logging", /\bconsole\./],
  ["a package import", /\b(?:from|import)\s*\(?\s*["'](?!\.)/],
  ["a triple-slash reference", /\/\/\/\s*<reference/],
];

const violations = (source: string) =>
  FORBIDDEN.filter(([, pattern]) => pattern.test(source)).map(([name]) => name);

describe("source guard", () => {
  it("finds the source files", () => {
    expect(Object.keys(sources)).toContain("../src/index.ts");
    expect(sources["../src/client.ts"]).toContain("class SlackClient");
  });

  it.each(Object.entries(sources))("%s runs anywhere", (_path, source) => {
    expect(violations(source)).toEqual([]);
  });

  it.each([
    ['import { createHmac } from "node:crypto";', "a node: import"],
    ['Buffer.from("x")', "Buffer"],
    ["process.env.TOKEN", "process"],
    ['require("crypto")', "require"],
    ['Bun.file("x")', "a Bun global"],
    ["console.log(1)", "logging"],
    ['import { z } from "zod";', "a package import"],
    ['import "zod";', "a package import"],
    ['await import("zod")', "a package import"],
    ['/// <reference types="node" />', "a triple-slash reference"],
  ])("catches %s", (source, expected) => {
    expect(violations(source)).toContain(expected);
  });

  it("allows what only looks like a Node global", () => {
    expect(violations("new ArrayBuffer(1); import('./x.js');")).toEqual([]);
  });
});
