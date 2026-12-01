/**
 * Text Slack shows as typed, apart from emoji.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/text-object
 */
export interface PlainTextObject {
  type: "plain_text";
  text: string;
  emoji?: boolean;
}

/**
 * Text with Slack markup.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/text-object
 */
export interface MrkdwnTextObject {
  type: "mrkdwn";
  text: string;
  verbatim?: boolean;
}

/**
 * Either kind of text object.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/text-object
 */
export type TextObject = PlainTextObject | MrkdwnTextObject;

/**
 * One choice in a select menu.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/option-object
 */
export interface OptionObject {
  text: PlainTextObject;
  value: string;
  description?: PlainTextObject;
}

/**
 * A labelled group of choices in a select menu.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/option-group-object
 */
export interface OptionGroupObject {
  label: PlainTextObject;
  options: OptionObject[];
}

/**
 * A dialog that asks the user to confirm an action.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/confirmation-dialog-object
 */
export interface ConfirmationDialog {
  title: PlainTextObject;
  text: PlainTextObject;
  confirm: PlainTextObject;
  deny: PlainTextObject;
  style?: "primary" | "danger";
}

/**
 * When a text input sends a `block_actions` payload.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/dispatch-action-configuration-object
 */
export interface DispatchActionConfig {
  trigger_actions_on?: ("on_enter_pressed" | "on_character_entered")[];
}

/**
 * A button.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/button-element
 */
export interface ButtonElement {
  type: "button";
  text: PlainTextObject;
  action_id?: string;
  url?: string;
  value?: string;
  style?: "primary" | "danger";
  confirm?: ConfirmationDialog;
  accessibility_label?: string;
}

/**
 * A select menu with a fixed list of choices.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/select-menu-element#static_select
 */
export interface StaticSelectElement {
  type: "static_select";
  action_id?: string;
  options?: OptionObject[];
  option_groups?: OptionGroupObject[];
  initial_option?: OptionObject;
  confirm?: ConfirmationDialog;
  focus_on_load?: boolean;
  placeholder?: PlainTextObject;
}

/**
 * A free-text field.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/plain-text-input-element
 */
export interface PlainTextInputElement {
  type: "plain_text_input";
  action_id?: string;
  initial_value?: string;
  multiline?: boolean;
  min_length?: number;
  max_length?: number;
  dispatch_action_config?: DispatchActionConfig;
  focus_on_load?: boolean;
  placeholder?: PlainTextObject;
}

/**
 * An element this SDK has no type for.
 * @see https://docs.slack.dev/reference/block-kit/block-elements
 */
export interface UnknownElement {
  type: string;
  [key: string]: unknown;
}

/**
 * Anything that goes inside a block.
 * @see https://docs.slack.dev/reference/block-kit/block-elements
 */
export type BlockElement =
  | ButtonElement
  | StaticSelectElement
  | PlainTextInputElement
  | UnknownElement;

/**
 * Text, with optional fields and an accessory.
 * @see https://docs.slack.dev/reference/block-kit/blocks/section-block
 */
export interface SectionBlock {
  type: "section";
  text?: TextObject;
  fields?: TextObject[];
  accessory?: BlockElement;
  block_id?: string;
  expand?: boolean;
}

/**
 * Small, secondary text and images.
 * @see https://docs.slack.dev/reference/block-kit/blocks/context-block
 */
export interface ContextBlock {
  type: "context";
  elements: (TextObject | UnknownElement)[];
  block_id?: string;
}

/**
 * A row of interactive elements.
 * @see https://docs.slack.dev/reference/block-kit/blocks/actions-block
 */
export interface ActionsBlock {
  type: "actions";
  elements: BlockElement[];
  block_id?: string;
}

/**
 * A horizontal line.
 * @see https://docs.slack.dev/reference/block-kit/blocks/divider-block
 */
export interface DividerBlock {
  type: "divider";
  block_id?: string;
}

/**
 * Large, bold text.
 * @see https://docs.slack.dev/reference/block-kit/blocks/header-block
 */
export interface HeaderBlock {
  type: "header";
  text: PlainTextObject;
  block_id?: string;
}

/**
 * A labelled form field.
 * @see https://docs.slack.dev/reference/block-kit/blocks/input-block
 */
export interface InputBlock {
  type: "input";
  label: PlainTextObject;
  element: BlockElement;
  dispatch_action?: boolean;
  block_id?: string;
  hint?: PlainTextObject;
  optional?: boolean;
}

/**
 * A block this SDK has no type for.
 * @see https://docs.slack.dev/reference/block-kit/blocks
 */
export interface UnknownBlock {
  type: string;
  [key: string]: unknown;
}

/**
 * Any Block Kit block.
 * @see https://docs.slack.dev/reference/block-kit/blocks
 */
export type Block =
  | SectionBlock
  | ContextBlock
  | ActionsBlock
  | DividerBlock
  | HeaderBlock
  | InputBlock
  | UnknownBlock;

/**
 * A modal, as sent to `views.open` and `views.update`.
 * @see https://docs.slack.dev/reference/views/modal-views
 */
export interface ModalView {
  type: "modal";
  title: PlainTextObject;
  blocks: Block[];
  submit?: PlainTextObject;
  close?: PlainTextObject;
  private_metadata?: string;
  callback_id?: string;
  clear_on_close?: boolean;
  notify_on_close?: boolean;
  external_id?: string;
}

/**
 * A Home tab, as sent to `views.publish`.
 * @see https://docs.slack.dev/reference/views/home-tab-views
 */
export interface HomeView {
  type: "home";
  blocks: Block[];
  private_metadata?: string;
  callback_id?: string;
  external_id?: string;
}

/**
 * A view as Slack returns it, in responses and payloads.
 * @see https://docs.slack.dev/reference/views
 */
export interface View {
  id: string;
  type: "modal" | "home";
  blocks: Block[];
  team_id?: string;
  title?: PlainTextObject;
  submit?: PlainTextObject | null;
  close?: PlainTextObject | null;
  private_metadata?: string;
  callback_id?: string;
  external_id?: string;
  hash?: string;
  root_view_id?: string;
  previous_view_id?: string | null;
  app_id?: string;
  bot_id?: string;
}
