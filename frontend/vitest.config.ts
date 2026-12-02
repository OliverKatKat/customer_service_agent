import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 只测纯逻辑（SSE 分帧 / 错误映射 / 单号提取），不需要 DOM
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
