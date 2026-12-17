import { defineConfig } from '@playwright/test';

// Uses the installed Chrome, on the real GPU where the platform allows it.
const gpu = process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 300_000,
  workers: 1,
  reporter: [['list']],
  use: { channel: 'chrome', launchOptions: { args: gpu } },
  webServer: [
    { command: 'node scripts/serve.ts out 3100', url: 'http://127.0.0.1:3100/', reuseExistingServer: true },
    { command: 'node scripts/serve.ts prototype 3101', url: 'http://127.0.0.1:3101/index.html', reuseExistingServer: true },
  ],
});
