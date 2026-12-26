import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (name) => readFileSync(`${import.meta.dirname}/../${name}`, 'utf8');

it('the content security policy allows the script in index.html, and no other', () => {
  const [, script] = read('index.html')
    .replaceAll('\r\n', '\n')
    .match(/<script>([\s\S]*?)<\/script>/);
  const hash = createHash('sha256').update(script).digest('base64');
  const { value } = JSON.parse(read('vercel.json')).headers[0].headers.find(
    ({ key }) => key === 'Content-Security-Policy',
  );
  expect(value).toContain(`script-src 'self' 'sha256-${hash}';`);
});
