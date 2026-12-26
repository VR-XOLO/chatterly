/**
 * Measures summaries on the chats in cases.js with Gemini itself. Run it before and after a change
 * to the prompt or the model:
 *
 *   npm run quality -w backend
 *   npm run quality -w backend -- --model=another-model --runs=3 --show
 *   npm run quality -w backend -- --save     keeps the result as the one to compare with
 *
 * Needs GOOGLE_GEMINI_API_KEY in backend/.env, and uses about 15 requests per run. Not part of
 * npm run check, because it needs a key and its result changes a little each time.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createModel } from '../../src/config/gemini.js';
import { loadEnv } from '../../src/config/env.js';
import { writeSummary } from '../../src/modules/conversation/services/summary.writer.js';
import { CASES } from './cases.js';
import { score } from './score.js';

const AT_ONCE = 3;
const MAX_TRIES = 7;
const print = (line) => process.stdout.write(`${line}\n`);
const savedFile = new URL('./saved.json', import.meta.url);

const { values: options } = parseArgs({
  options: {
    model: { type: 'string' },
    runs: { type: 'string', default: '2' },
    show: { type: 'boolean', default: false },
    save: { type: 'boolean', default: false },
  },
});
const env = loadEnv();
const modelName = options.model ?? env.GEMINI_MODEL;
const model = createModel({ ...env, GEMINI_MODEL: modelName });
if (!model) throw new Error('GOOGLE_GEMINI_API_KEY is missing in backend/.env');

/** Waits and tries again when the free tier is busy, which says nothing about quality. */
const ai = {
  async *stream({ system, messages, maxOutputTokens, responseSchema, signal }) {
    const request = { system, messages, maxOutputTokens, responseSchema, signal };
    for (let tries = 1; ; tries += 1) {
      const parts = [];
      try {
        for await (const part of model.stream(request)) parts.push(part);
        yield* parts;
        return;
      } catch (err) {
        if (err.kind !== 'busy' || tries === MAX_TRIES) throw err;
        await wait(4_000 * tries, null, { signal });
      }
    }
  },
};

const jobs = CASES.flatMap((one) => Array.from({ length: Number(options.runs) }, () => one));
const results = new Map(CASES.map(({ name }) => [name, { passed: 0, total: 0, problems: [] }]));
let failures = 0;
async function work() {
  for (let one = jobs.shift(); one; one = jobs.shift()) {
    const { signal } = new AbortController();
    const request = {
      ai,
      userId: 'quality',
      reader: 'Priya',
      members: ['Priya'],
      messages: one.messages,
      signal,
    };
    const result = results.get(one.name);
    try {
      const points = await writeSummary(request);
      if (options.show) {
        const lines = points.map(({ text, sources }) => `  ${text} [${sources.join(', ')}]`);
        print(`\n${one.name}\n${lines.join('\n')}`);
      }
      const { passed, total, problems } = score(one, points);
      result.passed += passed;
      result.total += total;
      result.problems.push(...problems);
    } catch (err) {
      failures += 1;
      result.problems.push(`no summary: ${err.message}`);
    }
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, work));

const percent = ({ passed, total }) => (total === 0 ? 0 : Math.round((passed / total) * 100));
const saved = existsSync(savedFile) ? JSON.parse(readFileSync(savedFile, 'utf8')) : null;
const all = { passed: 0, total: 0 };
print(`\n${modelName}, ${options.runs} runs of each chat`);
if (saved) print(`Compared with ${saved.model}, ${saved.runs} runs, ${saved.date}`);
for (const [name, result] of results) {
  all.passed += result.passed;
  all.total += result.total;
  const before = saved?.cases[name];
  const change = before === undefined ? '' : `  (was ${before}%)`;
  print(`${String(percent(result)).padStart(4)}%  ${name}${change}`);
  for (const problem of result.problems) print(`         ${problem}`);
}
print(`${String(percent(all)).padStart(4)}%  All${saved ? `  (was ${saved.all}%)` : ''}`);
if (failures > 0) print(`${failures} summaries could not be made and are not in the score`);

if (options.save && failures === 0) {
  const cases = Object.fromEntries([...results].map(([name, result]) => [name, percent(result)]));
  const date = new Date().toISOString().slice(0, 10);
  const kept = { model: modelName, runs: Number(options.runs), date, all: percent(all), cases };
  writeFileSync(savedFile, `${JSON.stringify(kept, null, 2)}\n`);
  print('Saved');
}
process.exit(failures > 0 ? 1 : 0);
