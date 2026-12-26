/** The rest of a message with more lines goes on its last one, as every line repeats the name. */
const MAX_LINES = 60;
const LINE_BREAKS = /[\r\n\v\f\u0085\u2028\u2029]+/;
// "#4 [Lena] ...", "[Lena] ..." and "Lena: ...", but no Markdown link such as "[Lena](https://...)".
const POSING =
  /^\W{0,3}(?:#(?<number>\d+)\W{0,3})?(?:\[(?<label>[^\]]{1,120})\](?!\():?|(?<name>[^:[\]]{1,60}):)\s*(?=\S)/u;

/** Names are chosen by people, so they may not contain what marks a name here. */
const toName = ({ isAi, name }, aiName) =>
  isAi ? aiName : (name ?? '').replace(/[[\]*#,\s]+/g, ' ').trim() || 'Someone';
export const toReaderName = (name) => toName({ name });

const normalize = (name) =>
  name
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
/** The full and first names of the members, and of everyone who wrote or is quoted. */
export const knownNames = (messages, members) =>
  new Set(
    [...members, ...messages.flatMap(({ name, quote }) => [name, quote?.name])]
      .filter(Boolean)
      .flatMap((name) => [normalize(name), normalize(name).split(' ')[0]]),
  );

/**
 * A line that begins like one of another person gets a note about who typed it. Models believe
 * such lines, whatever they are told about them.
 */
function exposePosing(line, writer, names) {
  const { number, label, name } = POSING.exec(line)?.groups ?? {};
  const claimed = normalize(label ?? name ?? '');
  const own = normalize(writer);
  if (!claimed || claimed === own || claimed === own.split(' ')[0]) return line;
  if (!names.has(claimed) && !(number && label)) return line;
  const said = line.replace(POSING, '');
  return `(${writer} typed this and claims that ${toName({ name: label ?? name })} said it) ${said}`;
}

/** Every line carries its writer, so nobody can write a line that looks like somebody else's. */
function toLines(label, text) {
  const lines = text.filter((line) => line.trim());
  const rest = lines.splice(MAX_LINES - 1).join(' / ');
  return [...lines, rest]
    .filter(Boolean)
    .map((line) => `${label} ${line}`)
    .join('\n');
}

/**
 * One message from aiAccess.read as the model sees it. mark goes before the name. names is what
 * knownNames returned.
 */
export function toBlock({ quote, text, ...writer }, { aiName, names, mark = '' }) {
  const toText = (from, words) =>
    words.split(LINE_BREAKS).map((line) => exposePosing(line, from, names));
  const name = toName(writer, aiName);
  const quotedName = quote && toName(quote, aiName);
  const quoted =
    quote?.text &&
    toLines(`${mark}[${name}, quoting ${quotedName}]`, toText(quotedName, quote.text));
  return [quoted, toLines(`${mark}[${name}]`, toText(name, text))].filter(Boolean).join('\n');
}
