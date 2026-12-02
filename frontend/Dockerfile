# 前端独立镜像：node 构建 → nginx 托管（同源反代 /api，SSE 关闭缓冲）
FROM node:20-alpine AS build
WORKDIR /app

# 依赖层单独一层，改代码不用重装
COPY package.json pnpm-lock.yaml .npmrc ./
# --ignore-scripts：esbuild 的 postinstall 只是校验/链接二进制，平台包 @esbuild/* 已作为可选依赖装好，
# 跳过它照样能 build（已实测：50 modules → 184 KB js）。带上这个参数可以避免 ERR_PNPM_IGNORED_BUILDS。
RUN corepack enable && pnpm install --frozen-lockfile --ignore-scripts

COPY . .
RUN pnpm build

FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
