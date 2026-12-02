import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 后端默认监听 58080（见项目 README「本地运行」里的 scripts/run_api.py --port 58080）。
// 如果改了端口，改这里一行即可；不要改成硬编码到业务代码里。
const API_TARGET = 'http://127.0.0.1:58080';

export default defineConfig({
  // 挂到 FastAPI 的子路径 /app/ 下，避免和仓库里既有的 app/web/assets 冲突
  base: '/app/',
  plugins: [react()],
  server: {
    // 显式绑 IPv4：Vite 默认 host 是 "localhost"，在 Windows 上常只监听 ::1，
    // 于是浏览器打开 127.0.0.1:5173 会 ERR_CONNECTION_REFUSED。
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      // 只代理 /api：前端的路由 /chat /review /demo 由 React Router 自己处理，
      // 不需要回退给后端，所以这里不要配 historyApiFallback 转发到后端。
      // vite 的 http-proxy 默认就是流式透传，SSE 不需要额外配置；
      // 唯一别做的是给 /api 加 compress 或自己包一层 buffer。
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
