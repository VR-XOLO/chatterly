import { setTimeout as wait } from 'node:timers/promises';
import { ModelError } from '../src/config/gemini.js';

/** Repeats the first and the last message, and makes up a third point that is in none. */
function toPoints(text) {
  const lines = [...text.matchAll(/^#(\d+) (?:\[([^\]]*)\] )?(.*)$/gm)];
  const toPoint = ([, number, name, line]) => ({
    text: name ? `${name} wrote: ${line}` : line,
    sources: [Number(number)],
  });
  return [
    ...[lines[0], lines.at(-1)].map(toPoint),
    { text: 'This was made up', sources: [99_999] },
  ];
}

/**
 * Behaves like src/config/gemini.js, but answers by itself, word by word. A question with "break
 * off" in it fails halfway the first time it is asked. Summaries come as JSON, like Gemini's.
 */
export function createFakeModel() {
  const broken = new Set();
  return {
    async *stream({ messages, responseSchema, signal }) {
      const { text } = messages.at(-1);
      if (responseSchema) {
        await wait(300, null, { signal });
        yield { text: JSON.stringify({ points: toPoints(text) }) };
        yield { usage: { input: 10, output: 10 }, isCut: false };
        return;
      }
      // In chats with other people, the request comes last, with a name before each line.
      const request = text.startsWith('Background:') && text.split('\n\nRequest:\n').at(-1);
      const question = request ? request.replace(/^\[[^\]]*\] /gm, '') : text;
      const words = `You wrote: ${question}`.split(/(?<= )/);
      const isBreaking = question.includes('break off') && !broken.has(question);
      if (isBreaking) broken.add(question);
      for (const [index, word] of words.entries()) {
        await wait(20, null, { signal });
        if (isBreaking && index > words.length / 2) throw new ModelError('busy', 'fake');
        yield { text: word };
      }
      yield { usage: { input: 10, output: words.length }, isCut: false };
    },
  };
}
