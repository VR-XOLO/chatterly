import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);

// Same shape as production, where Vercel forwards /api to Render.
const proxy = {
  '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:4100', changeOrigin: true },
  '/socket.io': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:4100', ws: true },
};

// Vercel sets the second one by itself. Link previews ignore addresses without a domain.
const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
const siteUrl =
  SITE_URL ??
  (VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:5180');

const socialPreview = {
  name: 'social-preview',
  transformIndexHtml: () =>
    Object.entries({
      'og:url': `${siteUrl}/`,
      'og:image': `${siteUrl}/social-preview.png`,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': 'Two messages in Chatterly: a question, and the answer with two blue ticks.',
    }).map(([property, content]) => ({ tag: 'meta', attrs: { property, content } })),
};

// The emoji picker reads the names of the emoji from here. Its default is a public server, which
// our content security policy blocks and which would see who opens the picker.
const emojiFiles = ['data', 'messages'].map((name) => ({
  path: `emoji/en/${name}.json`,
  read: () => readFileSync(require.resolve(`emojibase-data/en/${name}.json`)),
}));
const emojiNames = {
  name: 'emoji-names',
  configureServer: ({ middlewares }) =>
    emojiFiles.forEach(({ path, read }) =>
      middlewares.use(`/${path}`, (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(read());
      }),
    ),
  generateBundle() {
    for (const { path, read } of emojiFiles) {
      this.emitFile({ type: 'asset', fileName: path, source: read() });
    }
  },
};

// The preview answers with the headers of the live site, so the E2E tests notice when the content
// security policy blocks something. There, files come from a local stand-in for Cloudinary.
const { headers } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url)));
const liveHeaders = Object.fromEntries(
  headers[0].headers.map(({ key, value }) => [
    key,
    process.env.FILES_ORIGIN
      ? value.replaceAll('https://res.cloudinary.com', process.env.FILES_ORIGIN)
      : value,
  ]),
);

export default defineConfig({
  plugins: [react(), tailwindcss(), socialPreview, emojiNames],
  // Fonts inside the stylesheet are blocked by the content security policy.
  build: { assetsInlineLimit: (path) => (path.endsWith('.woff2') ? false : undefined) },
  server: { port: 5180, strictPort: true, proxy },
  preview: { port: 5180, strictPort: true, proxy, headers: liveHeaders },
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.js',
    restoreMocks: true,
    testTimeout: 15_000,
  },
});
