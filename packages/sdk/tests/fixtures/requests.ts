/** The worked example in https://docs.slack.dev/authentication/verifying-requests-from-slack */
export const SLACK_EXAMPLE = {
  signingSecret: "8f742231b10e8888abcd99yyyzzz85a5",
  timestamp: "1531420618",
  signature: "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503",
  body: "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c",
} as const;

/** Adapted from https://docs.slack.dev/reference/events/app_mention, with a bot authorization. */
export const APP_MENTION_ENVELOPE = {
  token: "XXYYZZ",
  team_id: "T123ABC456",
  api_app_id: "A123ABC456",
  event: {
    type: "app_mention",
    user: "U061F7AUR",
    text: "<@U0LAN0Z89> is it everything a river should be?",
    ts: "1515449522.000016",
    channel: "C123ABC456",
    event_ts: "1515449522000016",
  },
  type: "event_callback",
  authorizations: [
    {
      enterprise_id: null,
      team_id: "T123ABC456",
      user_id: "U0LAN0Z89",
      is_bot: true,
      is_enterprise_install: false,
    },
  ],
  event_id: "Ev123ABC456",
  event_time: 123456789,
};

/** From https://docs.slack.dev/reference/interaction-payloads/block_actions-payload */
export const BLOCK_ACTIONS_PAYLOAD = {
  type: "block_actions",
  team: { id: "T9TK3CUKW", domain: "example" },
  user: { id: "UA8RXUSPL", username: "jtorrance", team_id: "T9TK3CUKW" },
  api_app_id: "AABA1ABCD",
  token: "9s8d9as89d8as9d8as989",
  container: {
    type: "message_attachment",
    message_ts: "1548261231.000200",
    attachment_id: 1,
    channel_id: "CBR2V3XEX",
    is_ephemeral: false,
    is_app_unfurl: false,
  },
  trigger_id: "12321423423.333649436676.d8c1bb837935619ccad0f624c448ffb3",
  channel: { id: "CBR2V3XEX", name: "review-updates" },
  message: {
    bot_id: "BAH5CA16Z",
    type: "message",
    text: "This content can't be displayed.",
    user: "UAJ2RU415",
    ts: "1548261231.000200",
  },
  response_url: "https://hooks.slack.com/actions/AABA1ABCD/1232321423432/D09sSasdasdAS9091209",
  actions: [
    {
      action_id: "WaXA",
      block_id: "=qXel",
      text: { type: "plain_text", text: "View", emoji: true },
      value: "click_me_123",
      type: "button",
      action_ts: "1548426417.840180",
    },
  ],
};

/** Trimmed from https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload */
export const VIEW_SUBMISSION_PAYLOAD = {
  type: "view_submission",
  team: { id: "T1234567", domain: "example-domain" },
  user: { id: "U1234567", username: "example-user" },
  view: {
    id: "VNHU13V36",
    type: "modal",
    title: { type: "plain_text", text: "Modal Title" },
    blocks: [],
    private_metadata: "shhh-its-secret",
    callback_id: "modal-with-inputs",
    state: {
      values: {
        multiline: {
          mlvalue: { type: "plain_text_input", value: "This is my example inputted value" },
        },
      },
    },
    hash: "156663117.cd33ad1f",
  },
};

/** From https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload */
export const VIEW_CLOSED_PAYLOAD = {
  type: "view_closed",
  team: { id: "TXXXXXX", domain: "coverbands" },
  user: { id: "UXXXXXX", name: "dreamweaver" },
  view: {
    id: "VXXXXXX",
    type: "modal",
    title: { type: "plain_text", text: "Modal Title" },
    blocks: [],
  },
  api_app_id: "AXXXXXX",
  is_cleared: false,
};

/** From https://docs.slack.dev/reference/interaction-payloads/shortcuts-interaction-payload */
export const SHORTCUT_PAYLOAD = {
  type: "shortcut",
  token: "XXXXXXXXXXXXX",
  action_ts: "1581106241.371594",
  team: { id: "TXXXXXXXX", domain: "shortcuts-test" },
  user: { id: "UXXXXXXXXX", username: "aman", team_id: "TXXXXXXXX" },
  callback_id: "shortcut_create_task",
  trigger_id: "944799105734.773906753841.38b5894552bdd4a780554ee59d1f3638",
};

/** From https://docs.slack.dev/reference/interaction-payloads/shortcuts-interaction-payload */
export const MESSAGE_ACTION_PAYLOAD = {
  token: "Nj2rfC2hU8mAfgaJLemZgO7H",
  callback_id: "chirp_message",
  type: "message_action",
  trigger_id: "13345224609.8534564800.6f8ab1f53e13d0cd15f96106292d5536",
  response_url:
    "https://hooks.slack.com/app-actions/T0MJR11A4/21974584944/yk1S9ndf35Q1flupVG5JbpM6",
  team: { id: "T0MJRM1A7", domain: "pandamonium" },
  channel: { id: "D0LFFBKLZ", name: "cats" },
  user: { id: "U0D15K92L", name: "dr_maomao" },
  message: {
    type: "message",
    user: "U0MJRG1AL",
    ts: "1516229207.000133",
    text: "World's smallest big cat! <https://youtube.com/watch?v=W86cTIoMv2U>",
  },
};
