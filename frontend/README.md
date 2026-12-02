# 前端抽取方案：chat.html / review.html / demo.html → React + TypeScript + Vite

这是一份**可直接落地**的迁移产物草案。它把 `customer_service_agent` 仓库里 `app/web/` 的三张静态页，换成一套标准的 Vite + React + TS 工程，**后端 API 契约完全不变**——`/api/v1/*`、SSE 事件格式、鉴权方式、字段名全部保持原样。

> 代码来源：`app/web/chat.html`（12752 B）、`app/web/review.html`（13919 B）、`app/web/demo.html`（3485 B）三个文件的全文，以及 `app/main.py` 的静态托管方式和项目 README。没有推测接口。

---

## 1. 边界：这次「抽」的是什么

| 保留不变 | 被替换 |
|---|---|
| `POST /api/v1/auth/login`（form-urlencoded） | 三份内联 `<style>` → 一份 `styles.css` |
| `POST /api/v1/submit` → `{ticket_id, task_id}` | 手写 `document.createElement` 字符串拼接 → JSX 组件 |
| `GET /api/v1/task/{id}/events`（SSE，带 Bearer） | 全局裸变量 `token/role/busy` → `SessionProvider` + 局部 state |
| `GET /api/v1/tickets/{id}/review` | 两页重复的 `api()` → `src/api/client.ts` |
| `GET /api/v1/reviews?state=&limit=` | 两页重复的登录表单 → `LoginCard` |
| `POST /api/v1/reviews/{id}/approve\|reject` | `setInterval` 裸轮询 → `useEffect` 定时器（带清理） |
| `expected_version` 防重放、409 处理、8s 轮询 | — |

一句话：**只换渲染层，不动协议层。**

## 2. 目录结构

```
customer-service-frontend/
├─ index.html                 # Vite 入口，只有 #root
├─ package.json               # react 18 / router 6 / vite 5 / ts 5
├─ pnpm-workspace.yaml        # 允许 esbuild 跑安装脚本（pnpm 11 默认禁止）
├─ tsconfig.json              # strict + noUnusedLocals，include 仅 src
├─ vite.config.ts             # host 127.0.0.1 + /api 代理到 58080
├─ Dockerfile                 # 多阶段：node 构建 → nginx 托管
├─ nginx.conf                 # SPA fallback + /api 反代（SSE 关缓冲）
├─ src/
│  ├─ main.tsx                # createRoot + Router + SessionProvider + ToastProvider
│  ├─ App.tsx                 # /demo /chat /review 三条路由
│  ├─ session.tsx             # 会话 context + 全局 401 处理
│  ├─ styles.css              # 设计 token + 全部组件样式
│  ├─ api/                    # 只做 IO
│  │  ├─ types.ts             # 接口请求/响应类型（snake_case）
│  │  ├─ client.ts            # api() + ApiError + login() + 401 钩子
│  │  └─ sse.ts               # streamTask()，手工解析 text/event-stream
│  ├─ hooks/                  # 状态机（页面只负责渲染）
│  │  ├─ useChatSession.ts    # 对话：提交 → 流式进度 → 终态，含中断
│  │  ├─ useReviewQueue.ts    # 队列：筛选 + 8s 轮询 + 手动刷新
│  │  ├─ useReviewDetail.ts   # 详情：选单 + 批准/驳回 + 409 重拉
│  │  └─ constants.ts         # POLL_MS
│  ├─ components/
│  │  ├─ AppHeader.tsx        # 标题 + 三页导航 + 身份 + 退出
│  │  ├─ LoginCard.tsx        # 账号密码 → signIn()
│  │  ├─ FeedbackLine.tsx     # 行内错误/提示
│  │  ├─ ToastProvider.tsx    # 右下角浮层（成功类反馈）
│  │  └─ ReviewDetail.tsx     # 证据 / 审计 / 批准驳回表单
│  ├─ pages/
│  │  ├─ DemoPage.tsx         # 入口页
│  │  ├─ ChatPage.tsx         # 135 行：输入 + 渲染
│  │  └─ ReviewPage.tsx       # 211 行：组合两个状态机
│  ├─ types/ui.ts             # FeedbackState（hook 与组件共用）
│  └─ utils/order.ts          # 从正文提取 ORD-XXXX 单号
```

## 3. 跑起来

### 3.1 先后端（照旧，不用改）

```bash
docker compose --env-file infra/eval-v3/.env -f infra/eval-v3/compose.yaml -p agent_eval_v3 up -d
./infra/eval-v3/run.ps1 -Exe python -Arguments @('scripts/run_api.py','--host','127.0.0.1','--port','58080')
# 另开终端：celery worker / beat（见项目 README）
```

### 3.2 前端开发

```bash
cd customer-service-frontend
pnpm install          # 或 npm install
pnpm dev              # http://127.0.0.1:5173/chat
```

`vite.config.ts` 把 `/api` 代理到 `:58080`，所以**跨域、Cookie、SSE 都不用额外处理**。改后端端口就改 `API_TARGET` 一行。

### 3.3 生产：让 FastAPI 托管 dist

```bash
pnpm build            # 产出 dist/，tsc --noEmit 会先卡一遍类型
```

把 `dist/` 放到 `app/web/dist/`，然后在 `app/main.py` **最后**追加下面这段（必须在所有 `include_router` / `app.mount` 之后）：

```python
_REACT_DIST = Path(__file__).resolve().parent / "web" / "dist"

if _REACT_DIST.is_dir():
    # 顺序很重要：先 mount 静态资源，再注册 catch-all，
    # 否则 /app/assets/*.js 会被兜底成 index.html（浏览器报 MIME 错误）
    app.mount("/app/assets", StaticFiles(directory=_REACT_DIST / "assets"), name="react-assets")

    @app.get("/app", include_in_schema=False)
    @app.get("/app/{path:path}", include_in_schema=False)
    def react_spa(path: str = ""):
        candidate = _REACT_DIST / path
        if path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_REACT_DIST / "index.html", headers={"Cache-Control": "no-store"})
```

### 为什么挂 `/app/` 而不是根路径

这个仓库的 `app/main.py` 里已经有 `app.mount("/assets", StaticFiles(directory="app/web/assets"))` 和 `/chat`、`/review`、`/demo`、`/login`、`/workbench` 五个 vanilla 页面。React 产物同样输出 `assets/`，挂根路径会**直接覆盖掉这套既有 UI**。所以：

- `vite.config.ts` 里 `base: '/app/'`
- `main.tsx` 里 `basename={import.meta.env.BASE_URL}`
- 后端挂 `/app/assets` + `/app/{path:path}`

两者并存：`/chat` 还是旧页，`/app/chat` 是新 React 页，可以对着比。新页的接口调用走绝对路径 `/api/v1`，同源，不需要额外反代。

> 如果你就是要**替换**旧页，把上面三个 `@app.get("/chat" | "/review" | "/demo")` 删掉、把 `base` 改回 `'/'`、挂载路径改成 `/` 即可（`/login`、`/workbench` 要另外处理，它们依赖旧 `assets/`）。

不想动 `main.py` 也行：用 nginx 托管 `dist` 并把 `/api` 反代到 58080（仓库里的 `nginx.conf` 就是这个配置）。

## 4. 逐段对照：旧代码到新组件

| 旧页面里的东西 | 新位置 | 说明 |
|---|---|---|
| `let token='', role='', tenantId='', busy=false` | `session.tsx` + 各组件 state | 会话集中，`busy` 下沉到用它的组件 |
| `const $ = id => document.getElementById(id)` | 删除 | JSX + `useRef` 取代 |
| `const el = (tag, text, className) => {...}` | 删除 | 直接写 JSX |
| `addBubble/startThinking/addStep/finishThinking` | `ChatPage` 的 `messages` / `steps` state | 思考块 = `steps !== null` 时渲染 |
| `clear(node)` + `append` 重建详情面板 | `<ReviewDetail detail={...} />` | 由 props 驱动重渲染 |
| `panel.dataset.reviewStatus`（用于轮询判断） | `detail.review.status` | 状态在数据里，不再塞 DOM |
| `setInterval(..., 8000)` 无清理 | `useEffect` + `return () => clearInterval` | 卸载/切页不留定时器 |
| 两页各自的 `api()` / `feedback()` | `api/client.ts` + `FeedbackLine` | 去重 |
| `data.detail` 字符串 → `new Error` | `ApiError.status` | 404/409 分支靠 `instanceof` |

## 5. 六个必须照着抄的协议细节（改错就白屏）

1. **登录必须是 form-urlencoded，且不要手写 `Content-Type`。** 后端是 `OAuth2PasswordRequestForm`，`new URLSearchParams({username, password})` 直接当 body 传，让浏览器自己补 header。写成 JSON 会 422。
2. **SSE 不能用 `EventSource`。** `/task/{id}/events` 要 `Authorization` 头，`EventSource` 不支持自定义头，必须 `fetch` + `body.getReader()` 手解析。`sse.ts` 已按 `\n\n` 切帧、`event:`/`data:` 两行解析，和旧页面逐字一致。
3. **终态判定有三个：`completed`、`degraded`、`failed`。** 漏掉 `degraded` 会导致进度条永远转圈。
4. **`/api/v1` 前缀 + `encodeURIComponent`。** path 参数（task_id / ticket_id）必须编码，旧页面就是这么写的。
5. **`expected_version` 是防重放的核心。** 从 `detail.review.version` 取，409 表示别人已经改过 → 重新拉详情再让用户操作。前端长度校验（凭据 16 位、驳回理由 ≥3 字）只是提前挡一下，别把它当校验层。
6. **轮询的语义是「已批准就刷详情，否则刷列表」。** 直接照抄 `review.html` 的 `setInterval` 分支，否则批准后看不到 `processing_state` 变化。

## 6. 验证状态

**已实跑通过（2026-11-30）：**

| 项 | 结果 |
|---|---|
| `tsc --noEmit` | **exit 0**，react 18.3.1 / router 6.30.6 / ts 5.9.3 / vite 5.4.21，`strict` + `noUnusedLocals` + `noUnusedParameters` 全开 |
| 后端联调（真实 FastAPI + Postgres + Redis + Qdrant + Celery） | 登录 → `/submit` → **SSE 9 条 progress + completed**（DeepSeek 真实回复）→ `/tickets/{id}/review` 404 分支 → 管理员队列 → 详情 `version=1` → 批准 → `approved/version=2` → 审计 `requested → approved → recovery_attempt → refund_applied` → 订单 `paid → refunded` |
| 浏览器实测 | `/chat` 流式气泡与思考块、单号自动识别、`/review` 队列筛选/详情/审批表单/骨架屏/移动端折叠 |

**未跑通：`vite build` 的打包阶段。** 原因是这台机器上的 DSH 沙箱禁止带管道的子进程（`spawn ... EPERM`），而 esbuild 的 postinstall 与 vite 打包都依赖它——**环境限制，不是代码问题**。你机器上按顺序过一遍：

1. `pnpm install`。pnpm 11 默认**不执行**依赖的安装脚本，若 `vite build` 报 `Cannot find package 'esbuild'`，跑一次 `pnpm approve-builds` 勾上 esbuild；本仓库已带 `pnpm-workspace.yaml`（`onlyBuiltDependencies: [esbuild]`）。
2. `pnpm typecheck` → 应该直接绿。
3. `pnpm dev` → `/chat` 用 `user1` / `123456`。
4. 发 `我要申请退款，订单号 ORD-512ECDF5`（`paid` 订单才会进审核）→ 应出现「已提交人工审核」。
5. `/review` 用 `admin` / `secure_password` → 审批凭据填 **≥16 位**（后端 schema 强制，例如 `DEMO-APPROVAL-2026`）→ 批准 → 8 秒内详情变「原型退款已完成」。
6. 手动构造 409：两个标签页同时打开同一条，先后批准 → 后一个应提示「请刷新审核详情后再试」并自动重拉。
7. `pnpm build` → 拷 dist 到 `app/web/dist` → 打下面 3.3 节的 `main.py` 补丁 → 访问 `http://127.0.0.1:58080/chat`，**刷新不 404**。

## 6.5 三种交付方式

| 方式 | 命令 | 适用 |
|---|---|---|
| 开发 | `pnpm dev`（5173，`/api` 代理到 58080） | 日常开发、热更新 |
| 独立容器 | `docker build -t csa-web . && docker run -p 8080:80 --add-host host.docker.internal:host-gateway csa-web` | 前端独立部署，nginx 反代后端（已处理 SPA fallback 与 SSE 关缓冲） |
| 同容器 | `pnpm build` → dist 放进 `app/web/dist` → `main.py` catch-all | 单进程交付，最省事 |

三种方式共用同一份前端代码，**区别只在「谁托管 dist、谁反代 /api」**。

## 6.6 测试（vitest）

```bash
pnpm test          # 一次性跑完
pnpm test:watch    # 开发时 watch
```

| 文件 | 用例 | 覆盖点 |
|---|---|---|
| `src/api/sse.test.ts` | 6 | progress → onStep；`completed` / `degraded` / `failed` → onDone；**一帧被拆成两个 chunk 仍能拼回**；非 2xx 抛错；`Authorization` + `Accept` 头 |
| `src/api/client.test.ts` | 6 | 字符串 `detail` 直接当文案；422 的 Pydantic 数组拼成可读文案；**401 触发全局登出**；登录的 401 **不**触发登出；`/api/v1` 前缀 + Bearer；登录必须是 form-urlencoded 且不手写 `Content-Type` |
| `src/utils/order.test.ts` | 4 | 中文句子里的单号、紧贴中文、小写转大写、无单号返回 null |

实测（node:20-alpine + pnpm 12 容器内）：

```
✓ src/utils/order.test.ts (4 tests) 2ms
✓ src/api/sse.test.ts (6 tests) 23ms
✓ src/api/client.test.ts (6 tests) 22ms

Test Files  3 passed (3)
     Tests  16 passed (16)   Duration 262ms
```

CI 模板见 `ci/github-workflow-frontend.yml`：复制到仓库的 `.github/workflows/frontend.yml` 就会在 push 时跑 `typecheck → test → build`。

> 踩坑记录：如果 `pnpm install` 之后 Node 报 `Cannot find package 'esbuild'`，通常是 pnpm 的链接层没建好（Windows 上偶发，沙箱环境下必现）。用 `pnpm install --node-linker=hoisted` 重建即可绕开 junction。

## 6.7 e2e（Playwright）

打的是**已部署的产物**（`http://127.0.0.1:58080/app`），不是 dev server——这样测的就是最终交付物。

```bash
pnpm exec playwright install chromium        # 只需一次
pnpm test:e2e                                # 7 条 UI 用例，不依赖 LLM

# 完整退款链路（真实 LLM + 真实批准，需要一张 paid 且未进审核的订单）
$env:E2E_ORDER_ID='ORD-1CF2C976'; pnpm test:e2e
```

| 文件 | 用例 | 说明 |
|---|---|---|
| `e2e/ui.spec.ts` | 7 | 未登录显示登录卡 / 密码错误留在登录页 / 客户进对话区 / 队列加载并打开详情 / **切筛选清空详情** / **375px 窄屏两级布局** / 审批码不足 16 位提示 |
| `e2e/refund-flow.spec.ts` | 1 | 提问（单号留空，验证自动识别）→ 等 SSE 与 Agent 回复 → 抓工单号 → 管理员批准 → 等 `原型退款已完成` + `refunded`。**无 `E2E_ORDER_ID` 时自动 skip** |

`playwright.config.ts` 里 `baseURL` 取 `E2E_BASE_URL`，默认 `http://127.0.0.1:58080/app`；想打 dev server 就设成 `http://127.0.0.1:5173/app`（vite 的 `base` 是 `/app/`，dev 也一样）。

> 完整链路那条为什么要有开关：它真的会调 LLM、真的会把订单退掉，不适合每次 CI 都跑。

## 7. 做完之后值得加的三件事

- **TanStack Query** 替掉手写 `loadList/loadDetail`：轮询 `refetchInterval: 8000`、`invalidateQueries` 处理 409，能删掉一半状态代码。
- **zod 校验响应**：`ReviewDetailResponse` 目前是手写 interface，后端字段漂移时前端会在 `undefined.toFixed()` 处炸；用 zod 在 `api()` 里 parse 一次，报错点会精确到字段。
- **Playwright 一条 e2e**：登录 → 提问 → 审核 → 批复，正好覆盖你 README 里那四张截图，比截图更抗回归。

如果目标是面全栈岗，这三件里 **TanStack Query + 一条 e2e** 性价比最高，也最容易在面试里讲清楚。
