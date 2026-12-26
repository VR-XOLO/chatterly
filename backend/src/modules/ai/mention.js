// Not in an email address such as omar@ai.example, and not in a longer name such as @aisha.
// Some keyboards write a wide ＠.
const MENTION = /(?<![\p{L}\p{N}_.@＠])[@＠]ai(?![\p{L}\p{N}_]|[.-][\p{L}\p{N}])/iu;

/** Whether a message asks the AI. The frontend has the same rule in features/ai/mention.js. */
export const mentionsAi = (text) => MENTION.test(text);
