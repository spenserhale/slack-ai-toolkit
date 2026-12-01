import type { Block, View } from "./blocks.js";

/**
 * One app installation the event is visible to.
 * @see https://docs.slack.dev/apis/events-api#callback-field
 */
export interface EventAuthorization {
  enterprise_id?: string | null;
  team_id?: string | null;
  user_id: string;
  is_bot: boolean;
  is_enterprise_install?: boolean;
}

/**
 * Who edited a message, and when.
 * @see https://docs.slack.dev/reference/events/message
 */
export interface MessageEdit {
  user: string;
  ts: string;
}

/**
 * A message that mentions the app.
 * @see https://docs.slack.dev/reference/events/app_mention
 */
export interface AppMentionEvent {
  type: "app_mention";
  /** Absent when a bot without a user posted the message. */
  user?: string;
  text: string;
  ts: string;
  channel: string;
  event_ts: string;
  thread_ts?: string;
  bot_id?: string;
  subtype?: string;
  edited?: MessageEdit;
  team?: string;
  blocks?: Block[];
}

/**
 * A message posted to a conversation the app can see.
 * @see https://docs.slack.dev/reference/events/message
 */
export interface MessageEvent {
  type: "message";
  subtype?: string;
  channel: string;
  channel_type?: string;
  user?: string;
  text?: string;
  ts: string;
  event_ts: string;
  thread_ts?: string;
  bot_id?: string;
  edited?: MessageEdit;
  team?: string;
  hidden?: boolean;
  blocks?: Block[];
}

/**
 * What a reaction was added to.
 * @see https://docs.slack.dev/reference/events/reaction_added#embedded-item-objects
 */
export type ReactionItem =
  | { type: "message"; channel: string; ts: string; channel_type?: string }
  | { type: "file"; file: string }
  | { type: "file_comment"; file_comment: string; file: string };

/**
 * Someone added an emoji reaction.
 * @see https://docs.slack.dev/reference/events/reaction_added
 */
export interface ReactionAddedEvent {
  type: "reaction_added";
  user: string;
  reaction: string;
  item: ReactionItem;
  /** Absent when the item's author is not a user, such as an incoming webhook. */
  item_user?: string;
  event_ts: string;
}

/**
 * A user opened the app's Home.
 * @see https://docs.slack.dev/reference/events/app_home_opened
 */
export interface AppHomeOpenedEvent {
  type: "app_home_opened";
  user: string;
  channel: string;
  event_ts?: string;
  tab?: "home" | "messages";
  /** The published Home view, once one exists. */
  view?: View;
}

/**
 * Any event this SDK has no type for.
 * @see https://docs.slack.dev/reference/events
 */
export interface UnknownEvent {
  type: string;
  [key: string]: unknown;
}

/**
 * Event types this SDK has types for, by their `type`.
 * @see https://docs.slack.dev/reference/events
 */
export interface SlackEventMap {
  app_mention: AppMentionEvent;
  message: MessageEvent;
  reaction_added: ReactionAddedEvent;
  app_home_opened: AppHomeOpenedEvent;
}

/**
 * The inner event of an envelope. Narrow it with `isEventType`.
 * @see https://docs.slack.dev/reference/events
 */
export type SlackEvent = SlackEventMap[keyof SlackEventMap] | UnknownEvent;

/**
 * The outer object of an Events API request.
 * @see https://docs.slack.dev/apis/events-api#callback-field
 */
export interface EventEnvelope {
  type: "event_callback";
  /** Unique across all workspaces. Dedupe on this. */
  event_id: string;
  event_time: number;
  team_id: string;
  api_app_id: string;
  authorizations?: EventAuthorization[];
  event: SlackEvent;
  event_context?: string;
  enterprise_id?: string;
  is_ext_shared_channel?: boolean;
  context_team_id?: string;
  context_enterprise_id?: string | null;
}

/**
 * Narrow an event to one of the types in `SlackEventMap`.
 *
 * Comparing `event.type` is not enough: `UnknownEvent` also matches any string.
 * @see https://docs.slack.dev/reference/events
 */
export function isEventType<EventType extends keyof SlackEventMap>(
  event: SlackEvent,
  type: EventType,
): event is SlackEventMap[EventType] {
  return event.type === type;
}

/**
 * The bot's own user ID from `authorizations`, or undefined when no bot authorization is present.
 * @see https://docs.slack.dev/apis/events-api#callback-field
 */
export function botUserId(envelope: Pick<EventEnvelope, "authorizations">): string | undefined {
  return envelope.authorizations?.find((authorization) => authorization.is_bot)?.user_id;
}

/**
 * Remove `<@userId>` from the text. Without a user ID, remove one leading mention.
 * @see https://docs.slack.dev/messaging/formatting-message-text#mentioning-users
 */
export function stripMention(text: string, userId?: string): string {
  if (userId === undefined) return text.replace(/^\s*<@[^>]+>/, "").trim();
  return text.replace(new RegExp(`<@${escapeRegExp(userId)}(?:\\|[^>]*)?>`, "g"), "").trim();
}

/**
 * The thread to reply in: `thread_ts`, or `ts` when the message is not in a thread.
 * @see https://docs.slack.dev/messaging/sending-and-scheduling-messages#threading
 */
export function threadTs(event: { ts: string; thread_ts?: string }): string {
  return event.thread_ts ?? event.ts;
}

/**
 * True when a bot posted the event: it has a `bot_id` or the `bot_message` subtype.
 * @see https://docs.slack.dev/reference/events/message/bot_message
 */
export function isFromBot(event: SlackEvent): boolean {
  return (
    ("bot_id" in event && Boolean(event.bot_id)) ||
    ("subtype" in event && event.subtype === "bot_message")
  );
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
