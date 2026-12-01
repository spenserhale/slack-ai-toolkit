import type { Block, HomeView, ModalView, View } from "./blocks.js";

/**
 * Web API methods whose docs list `application/json` as a content type. Every other method gets a
 * form-encoded body, which all methods accept. Checked against Slack's method pages on 2026-12-01.
 * @see https://docs.slack.dev/apis/web-api#posting_json
 */
export const JSON_METHODS: ReadonlySet<string> = new Set([
  "auth.test",
  "chat.delete",
  "chat.postEphemeral",
  "chat.postMessage",
  "chat.update",
  "conversations.history",
  "files.completeUploadExternal",
  "reactions.add",
  "reactions.remove",
  "views.open",
  "views.publish",
  "views.update",
]);

/**
 * Web API methods that only read, so the client may send them again after a 5xx. A method that is
 * not listed is treated as a write.
 * @see https://docs.slack.dev/reference/methods
 */
export const READ_METHODS: ReadonlySet<string> = new Set([
  "auth.test",
  "chat.getPermalink",
  "conversations.history",
  "conversations.info",
  "conversations.list",
  "conversations.members",
  "conversations.replies",
  "files.info",
  "files.list",
  "reactions.get",
  "reactions.list",
  "team.info",
  "users.conversations",
  "users.info",
  "users.list",
  "users.lookupByEmail",
]);

/**
 * Fields every successful Web API response can have.
 * @see https://docs.slack.dev/apis/web-api#responses
 */
export interface SlackApiResponse {
  ok: true;
  warning?: string;
  response_metadata?: {
    next_cursor?: string | null;
    messages?: string[];
    warnings?: string[];
  };
}

/**
 * Structured data attached to a message.
 * @see https://docs.slack.dev/messaging/message-metadata
 */
export interface MessageMetadata {
  event_type?: string;
  event_payload?: Record<string, unknown>;
  entities?: unknown[];
}

/**
 * A message as the Web API returns it.
 * @see https://docs.slack.dev/messaging/retrieving-messages
 */
export interface SlackMessage {
  type?: string;
  subtype?: string;
  text?: string;
  user?: string;
  bot_id?: string;
  username?: string;
  ts?: string;
  thread_ts?: string;
  parent_user_id?: string;
  reply_count?: number;
  blocks?: Block[];
  attachments?: unknown[];
  [key: string]: unknown;
}

/**
 * The parts of a message you write.
 * @see https://docs.slack.dev/messaging
 */
export interface MessageContent {
  text?: string;
  blocks?: Block[];
  attachments?: unknown[];
  /** Standard Markdown. Do not combine with `text` or `blocks`. */
  markdown_text?: string;
}

/**
 * Arguments for `chat.postMessage`.
 * @see https://docs.slack.dev/reference/methods/chat.postMessage
 */
export interface ChatPostMessageParams extends MessageContent {
  channel: string;
  thread_ts?: string;
  reply_broadcast?: boolean;
  unfurl_links?: boolean;
  unfurl_media?: boolean;
  unfurl_app_links?: boolean;
  link_names?: boolean;
  mrkdwn?: boolean;
  parse?: string;
  metadata?: MessageMetadata;
  username?: string;
  icon_emoji?: string;
  icon_url?: string;
}

/**
 * Response from `chat.postMessage`.
 * @see https://docs.slack.dev/reference/methods/chat.postMessage
 */
export interface ChatPostMessageResponse extends SlackApiResponse {
  channel: string;
  ts: string;
  message: SlackMessage;
}

/**
 * Arguments for `chat.update`.
 * @see https://docs.slack.dev/reference/methods/chat.update
 */
export interface ChatUpdateParams extends MessageContent {
  channel: string;
  ts: string;
  reply_broadcast?: boolean;
  link_names?: boolean;
  parse?: string;
  metadata?: MessageMetadata;
  file_ids?: string[];
}

/**
 * Response from `chat.update`.
 * @see https://docs.slack.dev/reference/methods/chat.update
 */
export interface ChatUpdateResponse extends SlackApiResponse {
  channel: string;
  ts: string;
  text?: string;
  message: SlackMessage;
}

/**
 * Arguments for `chat.postEphemeral`.
 * @see https://docs.slack.dev/reference/methods/chat.postEphemeral
 */
export interface ChatPostEphemeralParams extends MessageContent {
  channel: string;
  user: string;
  thread_ts?: string;
  link_names?: boolean;
  parse?: string;
  metadata?: MessageMetadata;
  username?: string;
  icon_emoji?: string;
  icon_url?: string;
}

/**
 * Response from `chat.postEphemeral`. `message_ts` does not work with `chat.update`.
 * @see https://docs.slack.dev/reference/methods/chat.postEphemeral
 */
export interface ChatPostEphemeralResponse extends SlackApiResponse {
  message_ts: string;
}

/**
 * Arguments for `chat.delete`.
 * @see https://docs.slack.dev/reference/methods/chat.delete
 */
export interface ChatDeleteParams {
  channel: string;
  ts: string;
}

/**
 * Response from `chat.delete`.
 * @see https://docs.slack.dev/reference/methods/chat.delete
 */
export interface ChatDeleteResponse extends SlackApiResponse {
  channel: string;
  ts: string;
}

/**
 * Arguments for `chat.getPermalink`.
 * @see https://docs.slack.dev/reference/methods/chat.getPermalink
 */
export interface ChatGetPermalinkParams {
  channel: string;
  message_ts: string;
}

/**
 * Response from `chat.getPermalink`.
 * @see https://docs.slack.dev/reference/methods/chat.getPermalink
 */
export interface ChatGetPermalinkResponse extends SlackApiResponse {
  channel: string;
  permalink: string;
}

/**
 * Arguments for `reactions.add`.
 * @see https://docs.slack.dev/reference/methods/reactions.add
 */
export interface ReactionsAddParams {
  channel: string;
  timestamp: string;
  /** Emoji name without colons. */
  name: string;
}

/**
 * Arguments for `reactions.remove`.
 * @see https://docs.slack.dev/reference/methods/reactions.remove
 */
export interface ReactionsRemoveParams {
  /** Emoji name without colons. */
  name: string;
  channel?: string;
  timestamp?: string;
  file?: string;
  file_comment?: string;
}

/**
 * Arguments for `conversations.history`.
 * @see https://docs.slack.dev/reference/methods/conversations.history
 */
export interface ConversationsHistoryParams {
  channel: string;
  cursor?: string;
  limit?: number;
  oldest?: string;
  latest?: string;
  inclusive?: boolean;
  include_all_metadata?: boolean;
}

/**
 * Arguments for `conversations.replies`.
 * @see https://docs.slack.dev/reference/methods/conversations.replies
 */
export interface ConversationsRepliesParams extends ConversationsHistoryParams {
  ts: string;
}

/**
 * Response from `conversations.history` and `conversations.replies`.
 * @see https://docs.slack.dev/reference/methods/conversations.history
 */
export interface ConversationsMessagesResponse extends SlackApiResponse {
  messages: SlackMessage[];
  has_more?: boolean;
}

/**
 * Arguments for `conversations.info`.
 * @see https://docs.slack.dev/reference/methods/conversations.info
 */
export interface ConversationsInfoParams {
  channel: string;
  include_locale?: boolean;
  include_num_members?: boolean;
}

/**
 * A conversation.
 * @see https://docs.slack.dev/reference/objects/conversation-object
 */
export interface SlackConversation {
  id: string;
  name?: string;
  is_channel?: boolean;
  is_group?: boolean;
  is_im?: boolean;
  is_mpim?: boolean;
  is_private?: boolean;
  is_archived?: boolean;
  is_member?: boolean;
  num_members?: number;
  user?: string;
  topic?: { value: string };
  purpose?: { value: string };
  [key: string]: unknown;
}

/**
 * Response from `conversations.info`.
 * @see https://docs.slack.dev/reference/methods/conversations.info
 */
export interface ConversationsInfoResponse extends SlackApiResponse {
  channel: SlackConversation;
}

/**
 * Arguments for `users.info`.
 * @see https://docs.slack.dev/reference/methods/users.info
 */
export interface UsersInfoParams {
  user: string;
  include_locale?: boolean;
}

/**
 * A user.
 * @see https://docs.slack.dev/reference/objects/user-object
 */
export interface SlackUser {
  id: string;
  team_id?: string;
  name?: string;
  real_name?: string;
  deleted?: boolean;
  tz?: string;
  tz_offset?: number;
  locale?: string;
  is_bot?: boolean;
  is_admin?: boolean;
  is_restricted?: boolean;
  is_ultra_restricted?: boolean;
  profile?: {
    display_name?: string;
    real_name?: string;
    /** Needs the `users:read.email` scope. */
    email?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Response from `users.info`.
 * @see https://docs.slack.dev/reference/methods/users.info
 */
export interface UsersInfoResponse extends SlackApiResponse {
  user: SlackUser;
}

/**
 * Response from `auth.test`.
 * @see https://docs.slack.dev/reference/methods/auth.test
 */
export interface AuthTestResponse extends SlackApiResponse {
  url: string;
  team: string;
  user: string;
  team_id: string;
  user_id: string;
  /** Set for bot tokens. */
  bot_id?: string;
  enterprise_id?: string;
}

/**
 * Arguments for `views.open`.
 * @see https://docs.slack.dev/reference/methods/views.open
 */
export interface ViewsOpenParams {
  view: ModalView;
  trigger_id?: string;
  interactivity_pointer?: string;
}

/**
 * Arguments for `views.update`. Pass `view_id` or `external_id`.
 * @see https://docs.slack.dev/reference/methods/views.update
 */
export interface ViewsUpdateParams {
  view: ModalView | HomeView;
  view_id?: string;
  external_id?: string;
  hash?: string;
}

/**
 * Arguments for `views.publish`.
 * @see https://docs.slack.dev/reference/methods/views.publish
 */
export interface ViewsPublishParams {
  user_id: string;
  view: HomeView;
  hash?: string;
}

/**
 * Response from the `views` methods.
 * @see https://docs.slack.dev/reference/methods/views.open
 */
export interface ViewsResponse extends SlackApiResponse {
  view: View;
}

/**
 * Response from `files.getUploadURLExternal`.
 * @see https://docs.slack.dev/reference/methods/files.getUploadURLExternal
 */
export interface FilesGetUploadUrlExternalResponse extends SlackApiResponse {
  upload_url: string;
  file_id: string;
}

/**
 * Arguments for `files.uploadV2`. Without `channel_id` or `channels` the file stays private.
 * @see https://docs.slack.dev/messaging/working-with-files#uploading_files
 */
export interface FilesUploadV2Params {
  filename: string;
  file: string | Blob | ArrayBuffer | Uint8Array<ArrayBuffer>;
  title?: string;
  alt_txt?: string;
  snippet_type?: string;
  channel_id?: string;
  /** Comma-separated channel or user IDs. */
  channels?: string;
  thread_ts?: string;
  initial_comment?: string;
  blocks?: Block[];
}

/**
 * Response from `files.completeUploadExternal`.
 * @see https://docs.slack.dev/reference/methods/files.completeUploadExternal
 */
export interface FilesCompleteUploadExternalResponse extends SlackApiResponse {
  files: { id: string; title?: string; [key: string]: unknown }[];
}
