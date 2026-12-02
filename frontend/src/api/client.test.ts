import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, login, setUnauthorizedHandler } from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(null);
  });

  it('字符串 detail 直接当错误文案', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ detail: '该工单尚无退款审核' }, 404)));

    const error = await api('/tickets/1/review').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: '该工单尚无退款审核', status: 404 });
  });

  it('422 的校验数组被拼成可读文案（审批码那类错误）', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ detail: [{ loc: ['body', 'approval_code'], msg: 'String should have at least 16 characters' }] }, 422),
      ),
    );

    const error = await api('/reviews/1/approve', { method: 'POST' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toContain('at least 16 characters');
    expect((error as ApiError).status).toBe(422);
  });

  it('401 触发全局登出钩子', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ detail: 'Not authenticated' }, 401)));

    await expect(api('/reviews', {}, 'expired')).rejects.toBeInstanceOf(ApiError);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('登录接口的 401 不触发登出（密码错不该把人踢出去）', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ detail: '用户名或密码错误' }, 401)));

    await expect(login('admin', 'wrong')).rejects.toMatchObject({ status: 401 });

    expect(handler).not.toHaveBeenCalled();
  });

  it('带 token 时补 Authorization 头，并前缀 /api/v1', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ reviews: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await api('/reviews?state=pending', {}, 'tk-123');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/reviews?state=pending');
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer tk-123');
  });

  it('登录用 form-urlencoded，且不手写 Content-Type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ access_token: 't', role: 'admin', tenant_id: 'merchant_default' }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await login('admin', 'secure_password');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/auth/login');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(URLSearchParams);
    expect((init.body as URLSearchParams).get('username')).toBe('admin');
    // 手写 Content-Type 会让 FastAPI 解析失败
    expect((init.headers as Headers).get('Content-Type')).toBeNull();
    expect(data.access_token).toBe('t');
  });
});
