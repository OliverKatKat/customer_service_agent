import type { LoginResponse } from './types';

const BASE = '/api/v1';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * 全局 401 处理。由 SessionProvider 注入（清会话 + 回登录页），
 * 这样每个页面都不用自己判 token 过期。
 */
type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

interface RequestOptions {
  /** 登录接口自己处理 401（密码错误），不能触发全局登出 */
  handleUnauthorized?: boolean;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

/** FastAPI 的 detail 既可能是字符串，也可能是 Pydantic 的校验错误数组。 */
function formatDetail(detail: unknown, status: number): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((item) =>
      item && typeof item === 'object' && 'msg' in item ? String((item as { msg: unknown }).msg) : '',
    );
    const text = parts.filter(Boolean).join('；');
    if (text) return text;
  }
  return `HTTP ${status}`;
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
  options: RequestOptions = {},
): Promise<T> {
  const { handleUnauthorized = true } = options;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${BASE}${path}`, { ...init, headers });
  const data = await readJson(response);

  if (!response.ok) {
    if (response.status === 401 && handleUnauthorized) onUnauthorized?.();
    const detail = (data as { detail?: unknown }).detail;
    throw new ApiError(formatDetail(detail, response.status), response.status);
  }

  return data as T;
}

/**
 * 登录。后端用的是 OAuth2PasswordRequestForm，所以：
 * - body 必须是 application/x-www-form-urlencoded
 * - 绝对不要手写 Content-Type（浏览器会自动补 `; charset=UTF-8`，写错会 422）
 */
export function login(username: string, password: string): Promise<LoginResponse> {
  return api<LoginResponse>(
    '/auth/login',
    { method: 'POST', body: new URLSearchParams({ username, password }) },
    undefined,
    { handleUnauthorized: false },
  );
}
