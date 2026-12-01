import type { Block, TextObject, View } from "./blocks.js";

/**
 * The user behind an interaction.
 * @see https://docs.slack.dev/reference/interaction-payloads
 */
export interface InteractionUser {
  id: string;
  username?: string;
  name?: string;
  team_id?: string;
}

/**
 * The workspace an interaction came from.
 * @see https://docs.slack.dev/reference/interaction-payloads
 */
export interface InteractionTeam {
  id: string;
  domain?: string;
}

/**
 * The channel an interaction came from.
 * @see https://docs.slack.dev/reference/interaction-payloads
 */
export interface InteractionChannel {
  id: string;
  name?: string;
}

/**
 * The message an interaction came from.
 * @see https://docs.slack.dev/reference/interaction-payloads/block_actions-payload
 */
export interface InteractionMessage {
  type: string;
  ts: string;
  text?: string;
  user?: string;
  bot_id?: string;
  thread_ts?: string;
  blocks?: Block[];
  [key: string]: unknown;
}

/**
 * Where the block action took place.
 * @see https://docs.slack.dev/reference/interaction-payloads/block_actions-payload
 */
export interface BlockActionContainer {
  type: string;
  message_ts?: string;
  channel_id?: string;
  thread_ts?: string;
  is_ephemeral?: boolean;
  view_id?: string;
  [key: string]: unknown;
}

/**
 * An option the user picked.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/option-object
 */
export interface SelectedOption {
  text: TextObject;
  value: string;
}

/**
 * One entry of a `block_actions` payload's `actions`.
 * @see https://docs.slack.dev/reference/interaction-payloads/block_actions-payload
 */
export interface BlockAction {
  type: string;
  action_id: string;
  block_id: string;
  action_ts?: string;
  /** Set for buttons and plain-text inputs. */
  value?: string | null;
  /** Set for static selects. Null when the user clears the selection. */
  selected_option?: SelectedOption | null;
  [key: string]: unknown;
}

/**
 * Values of the stateful elements in a view or message, by `block_id` then `action_id`.
 * @see https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload
 */
export interface InteractionState {
  values: Record<string, Record<string, StateValue>>;
}

/**
 * One value inside `InteractionState`.
 * @see https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload
 */
export interface StateValue {
  type: string;
  value?: string | null;
  selected_option?: SelectedOption | null;
  [key: string]: unknown;
}

/**
 * A user used an interactive element.
 * @see https://docs.slack.dev/reference/interaction-payloads/block_actions-payload
 */
export interface BlockActionsPayload {
  type: "block_actions";
  user: InteractionUser;
  team: InteractionTeam | null;
  api_app_id: string;
  container: BlockActionContainer;
  trigger_id: string;
  actions: BlockAction[];
  /** Absent when the element is in a view. */
  channel?: InteractionChannel;
  /** Absent when the element is in a view. */
  message?: InteractionMessage;
  /** Absent when the element is in a message. */
  view?: View;
  state?: InteractionState;
  /** Absent when the element is in a view. */
  response_url?: string;
  hash?: string;
}

/**
 * A `response_url` for a conversation the user picked in a modal.
 * @see https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload
 */
export interface ViewResponseUrl {
  block_id: string;
  action_id: string;
  channel_id: string;
  response_url: string;
}

/**
 * A user submitted a modal.
 * @see https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload#view_submission
 */
export interface ViewSubmissionPayload {
  type: "view_submission";
  user: InteractionUser;
  team: InteractionTeam | null;
  api_app_id?: string;
  trigger_id?: string;
  view: View & { state: InteractionState };
  response_urls?: ViewResponseUrl[];
}

/**
 * A user closed a modal that was opened with `notify_on_close`.
 * @see https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload#view_closed
 */
export interface ViewClosedPayload {
  type: "view_closed";
  user: InteractionUser;
  team: InteractionTeam | null;
  api_app_id?: string;
  view: View;
  is_cleared: boolean;
}

/**
 * A user ran a global shortcut.
 * @see https://docs.slack.dev/reference/interaction-payloads/shortcuts-interaction-payload
 */
export interface ShortcutPayload {
  type: "shortcut";
  callback_id: string;
  trigger_id: string;
  user: InteractionUser;
  team: InteractionTeam | null;
  action_ts: string;
}

/**
 * A user ran a message shortcut.
 * @see https://docs.slack.dev/reference/interaction-payloads/shortcuts-interaction-payload
 */
export interface MessageActionPayload {
  type: "message_action";
  callback_id: string;
  trigger_id: string;
  response_url: string;
  user: InteractionUser;
  team: InteractionTeam | null;
  channel: InteractionChannel;
  message: InteractionMessage;
}

/**
 * The interaction payloads this SDK parses, discriminated by `type`.
 * @see https://docs.slack.dev/reference/interaction-payloads
 */
export type InteractionPayload =
  | BlockActionsPayload
  | ViewSubmissionPayload
  | ViewClosedPayload
  | ShortcutPayload
  | MessageActionPayload;

/**
 * The form fields of a slash command.
 * @see https://docs.slack.dev/interactivity/implementing-slash-commands#command_payload_descriptions
 */
export interface SlashCommand {
  /** The command the user typed, such as `/weather`. */
  command: string;
  /** Everything after the command. */
  text: string;
  response_url: string;
  trigger_id: string;
  user_id: string;
  /** Deprecated by Slack. Use `user_id`. */
  user_name?: string;
  team_id: string;
  team_domain?: string;
  channel_id: string;
  channel_name?: string;
  api_app_id: string;
  enterprise_id?: string;
  enterprise_name?: string;
}
