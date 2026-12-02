import { defineConfig, devices } from '@playwright/test';

/**
 * e2e 打的是**已部署的产物**（FastAPI 的 /app/），不是 dev server：
 * 这样测的就是最终交付物，不需要 vite，也不受 HMR 影响。
 *
 * 默认指向本机 58080；在容器里跑时用 E2E_BASE_URL=http://host.docker.internal:58080/app
 */
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:58080/app';

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    headless: true,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
