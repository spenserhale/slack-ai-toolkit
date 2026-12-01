import type {
  ActionsBlock,
  Block,
  BlockElement,
  ButtonElement,
  ConfirmationDialog,
  ContextBlock,
  DividerBlock,
  HeaderBlock,
  InputBlock,
  MrkdwnTextObject,
  OptionObject,
  PlainTextInputElement,
  PlainTextObject,
  SectionBlock,
  StaticSelectElement,
  TextObject,
  UnknownElement,
} from "./blocks.js";
import { ErrorCode, SlackError } from "./errors.js";
import { LIMITS } from "./limits.js";

/**
 * Build a section block. A string becomes `mrkdwn` text.
 * @see https://docs.slack.dev/reference/block-kit/blocks/section-block
 */
export function section(options: {
  text?: string | TextObject;
  fields?: (string | TextObject)[];
  accessory?: BlockElement;
  block_id?: string;
  expand?: boolean;
}): SectionBlock {
  const { text, fields, ...rest } = options;
  if (text === undefined && !fields?.length) fail("section needs text or fields");
  checkCount("section.fields", fields, LIMITS.sectionFields);
  checkLength("section.block_id", rest.block_id, LIMITS.blockId);
  return {
    type: "section",
    ...(text !== undefined && { text: mrkdwn("section.text", text, LIMITS.sectionText) }),
    ...(fields && {
      fields: fields.map((field, index) =>
        mrkdwn(`section.fields[${index}]`, field, LIMITS.sectionFieldText),
      ),
    }),
    ...rest,
  };
}

/**
 * Build a context block. A string becomes `mrkdwn` text.
 * @see https://docs.slack.dev/reference/block-kit/blocks/context-block
 */
export function context(options: {
  elements: (string | TextObject | UnknownElement)[];
  block_id?: string;
}): ContextBlock {
  checkCount("context.elements", options.elements, LIMITS.contextElements);
  checkLength("context.block_id", options.block_id, LIMITS.blockId);
  return {
    type: "context",
    ...options,
    elements: options.elements.map((element, index) =>
      typeof element === "string" || isTextObject(element)
        ? mrkdwn(`context.elements[${index}]`, element, LIMITS.textObject)
        : element,
    ),
  };
}

/**
 * Build an actions block.
 * @see https://docs.slack.dev/reference/block-kit/blocks/actions-block
 */
export function actions(options: { elements: BlockElement[]; block_id?: string }): ActionsBlock {
  checkCount("actions.elements", options.elements, LIMITS.actionsElements);
  checkLength("actions.block_id", options.block_id, LIMITS.blockId);
  return { type: "actions", ...options };
}

/**
 * Build a divider block.
 * @see https://docs.slack.dev/reference/block-kit/blocks/divider-block
 */
export function divider(options: { block_id?: string } = {}): DividerBlock {
  checkLength("divider.block_id", options.block_id, LIMITS.blockId);
  return { type: "divider", ...options };
}

/**
 * Build a header block. A string becomes `plain_text`.
 * @see https://docs.slack.dev/reference/block-kit/blocks/header-block
 */
export function header(options: {
  text: string | PlainTextObject;
  block_id?: string;
}): HeaderBlock {
  checkLength("header.block_id", options.block_id, LIMITS.blockId);
  return {
    type: "header",
    ...options,
    text: plainText("header.text", options.text, LIMITS.headerText),
  };
}

/**
 * Build an input block. A string label or hint becomes `plain_text`.
 * @see https://docs.slack.dev/reference/block-kit/blocks/input-block
 */
export function input(options: {
  label: string | PlainTextObject;
  element: BlockElement;
  hint?: string | PlainTextObject;
  dispatch_action?: boolean;
  optional?: boolean;
  block_id?: string;
}): InputBlock {
  const { label, hint, ...rest } = options;
  checkLength("input.block_id", rest.block_id, LIMITS.blockId);
  return {
    type: "input",
    ...rest,
    label: plainText("input.label", label, LIMITS.inputLabel),
    ...(hint !== undefined && { hint: plainText("input.hint", hint, LIMITS.inputHint) }),
  };
}

/**
 * Build a button. A string becomes `plain_text`.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/button-element
 */
export function button(
  options: Omit<ButtonElement, "type" | "text"> & { text: string | PlainTextObject },
): ButtonElement {
  checkLength("button.action_id", options.action_id, LIMITS.actionId);
  checkLength("button.url", options.url, LIMITS.buttonUrl);
  checkLength("button.value", options.value, LIMITS.buttonValue);
  checkLength(
    "button.accessibility_label",
    options.accessibility_label,
    LIMITS.buttonAccessibilityLabel,
  );
  checkConfirm("button.confirm", options.confirm);
  return {
    type: "button",
    ...options,
    text: plainText("button.text", options.text, LIMITS.buttonText),
  };
}

/**
 * Build a static select menu. Pass either `options` or `option_groups`.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/select-menu-element#static_select
 */
export function static_select(
  options: Omit<StaticSelectElement, "type" | "placeholder"> & {
    placeholder?: string | PlainTextObject;
  },
): StaticSelectElement {
  const { placeholder, ...rest } = options;
  if ((rest.options === undefined) === (rest.option_groups === undefined)) {
    fail("static_select needs exactly one of options and option_groups");
  }
  checkLength("static_select.action_id", rest.action_id, LIMITS.actionId);
  checkOptions("static_select.options", rest.options);
  checkCount("static_select.option_groups", rest.option_groups, LIMITS.selectOptionGroups);
  rest.option_groups?.forEach((group, index) => {
    const path = `static_select.option_groups[${index}]`;
    checkText(`${path}.label`, group.label.text, LIMITS.optionGroupLabel);
    checkOptions(`${path}.options`, group.options);
  });
  if (rest.initial_option) checkOptions("static_select.initial_option", [rest.initial_option]);
  checkConfirm("static_select.confirm", rest.confirm);
  return {
    type: "static_select",
    ...rest,
    ...(placeholder !== undefined && {
      placeholder: plainText("static_select.placeholder", placeholder, LIMITS.placeholder),
    }),
  };
}

/**
 * Build a plain-text input. A string placeholder becomes `plain_text`.
 * @see https://docs.slack.dev/reference/block-kit/block-elements/plain-text-input-element
 */
export function plain_text_input(
  options: Omit<PlainTextInputElement, "type" | "placeholder"> & {
    placeholder?: string | PlainTextObject;
  } = {},
): PlainTextInputElement {
  const { placeholder, ...rest } = options;
  checkLength("plain_text_input.action_id", rest.action_id, LIMITS.actionId);
  checkRange("plain_text_input.min_length", rest.min_length, 0, LIMITS.plainTextInputLength);
  checkRange("plain_text_input.max_length", rest.max_length, 1, LIMITS.plainTextInputLength);
  return {
    type: "plain_text_input",
    ...rest,
    ...(placeholder !== undefined && {
      placeholder: plainText("plain_text_input.placeholder", placeholder, LIMITS.placeholder),
    }),
  };
}

/**
 * Check that a message has no more blocks than Slack allows, and return them.
 * @see https://docs.slack.dev/reference/block-kit/blocks
 */
export function messageBlocks(blocks: Block[]): Block[] {
  checkCount("blocks in a message", blocks, LIMITS.blocksPerMessage);
  return blocks;
}

/**
 * Check that a modal or Home tab has no more blocks than Slack allows, and return them.
 * @see https://docs.slack.dev/reference/block-kit/blocks
 */
export function viewBlocks(blocks: Block[]): Block[] {
  checkCount("blocks in a view", blocks, LIMITS.blocksPerView);
  return blocks;
}

function mrkdwn(path: string, text: string | TextObject, max: number): TextObject {
  const textObject: TextObject =
    typeof text === "string" ? ({ type: "mrkdwn", text } satisfies MrkdwnTextObject) : text;
  checkText(path, textObject.text, max);
  return textObject;
}

function plainText(path: string, text: string | PlainTextObject, max: number): PlainTextObject {
  const textObject: PlainTextObject =
    typeof text === "string" ? { type: "plain_text", text } : text;
  checkText(path, textObject.text, max);
  return textObject;
}

function isTextObject(element: TextObject | UnknownElement): element is TextObject {
  return element.type === "mrkdwn" || element.type === "plain_text";
}

function checkText(path: string, text: string, max: number): void {
  if (text.length === 0) fail(`${path} is empty`);
  checkLength(path, text, max);
}

function checkLength(path: string, text: string | undefined, max: number): void {
  if (text !== undefined && text.length > max) {
    fail(`${path} is ${text.length} characters long, and the limit is ${max}`);
  }
}

function checkCount(path: string, items: readonly unknown[] | undefined, max: number): void {
  if (items && items.length > max) {
    fail(`${path}: got ${items.length} items, and the limit is ${max}`);
  }
}

function checkRange(path: string, value: number | undefined, min: number, max: number): void {
  if (value !== undefined && (!Number.isInteger(value) || value < min || value > max)) {
    fail(`${path} must be a whole number from ${min} to ${max}, got ${value}`);
  }
}

function checkOptions(path: string, options: readonly OptionObject[] | undefined): void {
  checkCount(path, options, LIMITS.selectOptions);
  options?.forEach((option, index) => {
    checkText(`${path}[${index}].text`, option.text.text, LIMITS.optionText);
    checkLength(`${path}[${index}].value`, option.value, LIMITS.optionValue);
    checkLength(
      `${path}[${index}].description`,
      option.description?.text,
      LIMITS.optionDescription,
    );
  });
}

function checkConfirm(path: string, confirm: ConfirmationDialog | undefined): void {
  if (confirm === undefined) return;
  checkText(`${path}.title`, confirm.title.text, LIMITS.confirmTitle);
  checkText(`${path}.text`, confirm.text.text, LIMITS.confirmText);
  checkText(`${path}.confirm`, confirm.confirm.text, LIMITS.confirmButton);
  checkText(`${path}.deny`, confirm.deny.text, LIMITS.confirmButton);
}

function fail(message: string): never {
  throw new SlackError({ code: ErrorCode.E_VALIDATION, message });
}
