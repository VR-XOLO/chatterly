const LINK = /\bhttps?:\/\/[^\s<>"]+/gi;

/** Punctuation after a link belongs to the sentence. A closing bracket only if none was opened. */
function trimEnd(url) {
  let end = url.length;
  while (end > 0) {
    const last = url[end - 1];
    const isOpened = last === ')' && url.slice(0, end - 1).includes('(');
    if (!/[.,!?;:'")\]]/.test(last) || isOpened) break;
    end -= 1;
  }
  return url.slice(0, end);
}

/** Splits text into plain strings and { url } parts. Only http and https count as links. */
export function linkify(text) {
  const parts = [];
  let position = 0;
  for (const { 0: match, index } of text.matchAll(LINK)) {
    const url = trimEnd(match);
    if (!URL.canParse(url)) continue;
    if (index > position) parts.push(text.slice(position, index));
    parts.push({ url });
    position = index + url.length;
  }
  if (position < text.length) parts.push(text.slice(position));
  return parts;
}
