---
title: Vision
description: Who the Slack toolkit is for, the problem it solves, and what it will not become.
---

## Who it is for

Developers and coding agents who build Slack apps on runtimes other than Node, such as Cloudflare Workers that answer mentions and handle button clicks.

## The problem

Slack's official JavaScript packages are built for Node. A Worker that needs to verify a request, read it, and reply in a thread has to turn on Node compatibility or write that code itself.

## What it is

A small TypeScript SDK for the Slack parts of an app: verify a request, parse it, call the Web API, answer a `response_url`, and build messages. It uses only Web standard APIs, so the same code runs in Cloudflare Workers, Bun, and Node 20+.

## What it is not

- An OAuth install flow or token store. It takes one workspace's bot token. An `oauth` module may come later.
- Socket Mode or RTM.
- An app framework, router, or middleware chain. The caller owns the fetch handler, the ack, and the queue.
- Storage. The caller dedupes on `event_id` in its own store.
- A CLI or MCP server, yet. Both come later in this repo.

## How we know it works

A Worker can drop hand-written Slack code for this package with no change in behavior, and deploy without `nodejs_compat`.
