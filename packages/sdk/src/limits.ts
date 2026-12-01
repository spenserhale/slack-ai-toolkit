import { ErrorCode, SlackError } from "./errors.js";

/**
 * Block Kit limits the builders enforce, read from Slack's docs on 2026-12-01.
 *
 * Text lengths are in UTF-16 units (`string.length`). Slack says "characters" without defining
 * them, and UTF-16 units are never fewer than characters, so text that passes here fits either way.
 * @see https://docs.slack.dev/reference/block-kit/blocks
 */
export const LIMITS = {
  /** https://docs.slack.dev/reference/block-kit/blocks */
  blocksPerMessage: 50,
  /** https://docs.slack.dev/reference/block-kit/blocks */
  blocksPerView: 100,
  /** Every block page, such as https://docs.slack.dev/reference/block-kit/blocks/section-block */
  blockId: 255,
  /** https://docs.slack.dev/reference/block-kit/blocks/section-block */
  sectionText: 3000,
  /** https://docs.slack.dev/reference/block-kit/blocks/section-block */
  sectionFields: 10,
  /** https://docs.slack.dev/reference/block-kit/blocks/section-block */
  sectionFieldText: 2000,
  /** https://docs.slack.dev/reference/block-kit/blocks/context-block */
  contextElements: 10,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/text-object */
  textObject: 3000,
  /** https://docs.slack.dev/reference/block-kit/blocks/actions-block */
  actionsElements: 25,
  /** https://docs.slack.dev/reference/block-kit/blocks/header-block */
  headerText: 150,
  /** https://docs.slack.dev/reference/block-kit/blocks/input-block */
  inputLabel: 2000,
  /** https://docs.slack.dev/reference/block-kit/blocks/input-block */
  inputHint: 2000,
  /** Every element page, such as https://docs.slack.dev/reference/block-kit/block-elements/button-element */
  actionId: 255,
  /** https://docs.slack.dev/reference/block-kit/block-elements/button-element */
  buttonText: 75,
  /** https://docs.slack.dev/reference/block-kit/block-elements/button-element */
  buttonUrl: 3000,
  /** https://docs.slack.dev/reference/block-kit/block-elements/button-element */
  buttonValue: 2000,
  /** https://docs.slack.dev/reference/block-kit/block-elements/button-element */
  buttonAccessibilityLabel: 75,
  /** https://docs.slack.dev/reference/block-kit/block-elements/select-menu-element */
  selectOptions: 100,
  /** https://docs.slack.dev/reference/block-kit/block-elements/select-menu-element */
  selectOptionGroups: 100,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/option-object */
  optionText: 75,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/option-object */
  optionValue: 150,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/option-object */
  optionDescription: 75,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/option-group-object */
  optionGroupLabel: 75,
  /** Selects and text inputs: https://docs.slack.dev/reference/block-kit/block-elements/plain-text-input-element */
  placeholder: 150,
  /** `min_length` and `max_length`: https://docs.slack.dev/reference/block-kit/block-elements/plain-text-input-element */
  plainTextInputLength: 3000,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/confirmation-dialog-object */
  confirmTitle: 100,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/confirmation-dialog-object */
  confirmText: 300,
  /** https://docs.slack.dev/reference/block-kit/composition-objects/confirmation-dialog-object */
  confirmButton: 30,
} as const;

/**
 * Cut text to at most `max` UTF-16 units, ending in "…" when anything was removed.
 * @see https://docs.slack.dev/reference/block-kit/composition-objects/text-object
 */
export function truncate(text: string, max: number): string {
  if (!Number.isInteger(max) || max < 1) {
    throw new SlackError({
      code: ErrorCode.E_VALIDATION,
      message: `truncate: max must be a whole number of at least 1, got ${max}`,
    });
  }
  if (text.length <= max) return text;
  // Drop a high surrogate left without its pair, so the cut never splits a character.
  return `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
}
