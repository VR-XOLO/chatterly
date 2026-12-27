import { defineConfig, devices } from '@playwright/test';

// Own ports, so the tests can run while the development servers are open.
const API_PORT = 4190;
const WEB_PORT = 4191;
const FILES_PORT = 4192;
const isCI = Boolean(process.env.CI);

// Uses the installed Chrome locally. CI downloads Playwright's own Chromium.
const browser = isCI ? {} : { channel: 'chrome' };

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
  },
  // Two projects cover both widths and both themes without running everything four times.
  projects: [
    {
      name: 'desktop light',
      use: {
        ...devices['Desktop Chrome'],
        ...browser,
        viewport: { width: 1280, height: 800 },
        colorScheme: 'light',
      },
    },
    {
      name: 'phone dark',
      use: {
        ...devices['Pixel 7'],
        ...browser,
        viewport: { width: 375, height: 812 },
        colorScheme: 'dark',
      },
    },
  ],
  webServer: [
    {
      command: 'npm run start:memory -w backend',
      cwd: '..',
      url: `http://localhost:${API_PORT}/api/health`,
      env: {
        PORT: String(API_PORT),
        LOCAL_FILES_PORT: String(FILES_PORT),
        NODE_ENV: 'test',
        LOG_LEVEL: 'warn',
        RATE_LIMITS: 'off',
        KLIPY_API_KEY: 'e2e', // gifs.spec.js answers in place of KLIPY.
      },
      timeout: 300_000, // The first run ever downloads MongoDB.
      stdout: 'pipe',
    },
    {
      command: `npm run build -w frontend && npm run preview -w frontend -- --port ${WEB_PORT}`,
      cwd: '..',
      url: `http://localhost:${WEB_PORT}`,
      env: {
        API_PROXY_TARGET: `http://localhost:${API_PORT}`,
        FILES_ORIGIN: `http://localhost:${FILES_PORT}`,
      },
    },
  ],
});
