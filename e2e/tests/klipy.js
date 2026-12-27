// A square of 1 by 1 pixels.
const picture = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const found = (title, width, height) => {
  const file = (name) => ({ url: `https://static.klipy.com/e2e/${name}`, width, height });
  const size = { webp: file('a.webp'), jpg: file('a.jpg') };
  return { type: 'gif', slug: title, title, file: { hd: size, sm: size } };
};

/** Answers in place of KLIPY. The content security policy is still checked by the browser. */
export async function fakeKlipy(page) {
  await page.route('https://static.klipy.com/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: picture }),
  );
  await page.route('https://api.klipy.com/**', (route) => {
    const url = new URL(route.request().url());
    const search = url.searchParams.get('q');
    const names = search ? [`${search} one`, `${search} two`] : ['popular one', 'popular two'];
    const data = names.map((name, index) => found(name, 400, index ? 400 : 200));
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { result: true, data: { data, has_next: false } },
    });
  });
}
