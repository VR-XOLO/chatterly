// Draws the social preview and the icons that cannot be SVG. Run after changing the logo, the
// colours or the headline: node e2e/scripts/make-images.js
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const publicFile = (name) =>
  fileURLToPath(new URL(`../../frontend/public/${name}`, import.meta.url));
const base64 = async (path) => (await readFile(path)).toString('base64');

const fontFile = async (name) => {
  const path = createRequire(import.meta.url).resolve(
    `@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`,
  );
  return `data:font/woff2;base64,${await base64(path)}`;
};
const [figtree, gabarito] = await Promise.all(['figtree', 'gabarito'].map(fontFile));
const logo = `data:image/svg+xml;base64,${await base64(publicFile('favicon.svg'))}`;

const preview = `
  <style>
    @font-face { font-family: Figtree; src: url(${figtree}); font-weight: 300 900; }
    @font-face { font-family: Gabarito; src: url(${gabarito}); font-weight: 400 900; }
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; padding: 64px 72px; background: #e9eeff; color: #141a38;
      font: 34px/1.35 Figtree; display: flex; flex-direction: column; }
    header { display: flex; align-items: center; gap: 18px; font-size: 40px; font-weight: 700; }
    header img { width: 56px; }
    h1, header { font-family: Gabarito; }
    h1 { margin-top: 44px; font-size: 76px; line-height: 1.12; letter-spacing: -0.01em; }
    .chat { margin-top: auto; display: flex; flex-direction: column; gap: 16px; }
    .chat p { padding: 14px 24px; border-radius: 28px 28px 28px 0; align-self: flex-start; background: #fff; }
    .chat .mine { align-self: flex-end; border-radius: 28px 28px 0; background: #2f55e8; color: #fff; }
    .row { display: flex; align-items: center; justify-content: flex-end; gap: 18px; }
    svg { width: 48px; fill: none; stroke: #2747cf; stroke-width: 1.9; stroke-linecap: round;
      stroke-linejoin: round; }
  </style>
  <header><img src="${logo}" alt="">Chatterly</header>
  <h1>Chat with people and groups<br>in your browser</h1>
  <div class="chat">
    <p>Are we still on for Saturday?</p>
    <div class="row">
      <svg viewBox="0 0 20 20"><path d="m1.5 10.5 3.5 3.5 7.5-8M8.5 13l1 1L17.5 6"/></svg>
      <p class="mine">Yes. I booked two seats on the 9:40 train.</p>
    </div>
  </div>`;

const icon = (size, padding) => `
  <style>body { margin: 0; ${padding ? 'background: #fff;' : ''} }
    img { display: block; width: ${size}px; height: ${size}px; padding: ${padding}px; box-sizing: border-box; }</style>
  <img src="${logo}" alt="">`;

const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' });
const draw = async (name, html, width, height, options) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: publicFile(name), ...options });
  await page.close();
};
await Promise.all([
  draw('social-preview.png', preview, 1200, 630),
  draw('favicon-48.png', icon(48, 0), 48, 48, { omitBackground: true }),
  // iOS rounds the corners itself and shows transparent parts as black.
  draw('apple-touch-icon.png', icon(180, 22), 180, 180),
]);
await browser.close();
