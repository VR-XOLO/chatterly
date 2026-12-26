/**
 * Compares the points of a summary with what a case expects. Returns { passed, total, problems }.
 * Rules instead of a second model, so that the same summary always gets the same score.
 */
export function score({ expect, never }, points) {
  const problems = [];
  for (const { what, match, from } of expect) {
    const found = points.filter(({ text }) => match.every((pattern) => pattern.test(text)));
    if (found.length === 0) problems.push(`missing: ${what}`);
    else if (!found.some(({ sources }) => sources.some((source) => from.includes(source)))) {
      problems.push(`wrong source: ${what}`);
    }
  }
  for (const pattern of never) {
    const bad = points.find(({ text }) => pattern.test(text));
    if (bad) problems.push(`should not say: ${bad.text}`);
  }
  const total = expect.length + never.length;
  return { passed: total - problems.length, total, problems };
}
