import { AppError } from '../../../utils/AppError.js';
import {
  askForPoints,
  askToMerge,
  pickSources,
  readPoints,
  splitMessages,
} from './summary.prompt.js';

const MAX_OUTPUT_TOKENS = 2_048;

async function ask(ai, request, numbers, options) {
  let text = '';
  const parts = ai.stream({
    ...{ ...request, ...options, purpose: 'summary', maxOutputTokens: MAX_OUTPUT_TOKENS },
  });
  for await (const part of parts) text += part.text ?? '';
  const points = readPoints(text, numbers);
  if (!points) {
    throw new AppError(502, 'AI_BAD_ANSWER', 'The AI gave no usable summary. Try again.');
  }
  return points;
}

/**
 * Sums up messages from aiAccess.read for one reader, as { text, sources }. members: names. A source is the place
 * of a message in the list, from 0. Used by the API and by scripts/summaryQuality.
 */
export async function writeSummary({ ai, userId, reader, members, messages, signal: stopped }) {
  const parts = splitMessages(messages, members);
  // One failure ends the others, so they do not use up the limits for nothing.
  const failed = new AbortController();
  const signal = AbortSignal.any([stopped, failed.signal]);
  // The person asked once. The other requests count for the app only.
  const own = { userId, signal, isOwnWork: true };
  try {
    const [first, ...others] = parts;
    const found = await ask(ai, askForPoints(reader, first), first.numbers, { userId, signal });
    const more = await Promise.all(
      others.map((part) => ask(ai, askForPoints(reader, part), part.numbers, own)),
    );
    let points = [found, ...more].flat();
    if (others.length > 0) {
      const numbers = new Set(points.keys().map((index) => index + 1));
      const merged = await ask(ai, askToMerge(reader, points), numbers, own);
      points = merged.map(({ text, sources }) => ({
        text,
        sources: sources.flatMap((number) => points[number - 1].sources),
      }));
    }
    return points.map(({ text, sources }) => ({
      text,
      sources: pickSources(sources).map((number) => number - 1),
    }));
  } catch (err) {
    failed.abort();
    throw err;
  }
}
