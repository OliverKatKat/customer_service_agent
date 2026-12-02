import { describe, expect, it, vi } from 'vitest';
import { streamTask } from './sse';

function sseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

function frame(event: string, payload: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

describe('streamTask', () => {
  it('progress 帧进 onStep，completed 帧进 onDone 并结束', async () => {
    const onStep = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          frame('progress', { status: 'queued', message: '工单已受理' }),
          frame('progress', { status: 'planning', message: '正在规划' }),
          frame('completed', { status: 'completed', result: '已提交人工审核' }),
        ]),
      ),
    );

    await streamTask('task-1', 'tk', { onStep, onDone });

    expect(onStep).toHaveBeenCalledTimes(2);
    expect(onStep.mock.calls[0][0]).toMatchObject({ status: 'queued', message: '工单已受理' });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toMatchObject({ result: '已提交人工审核' });

    vi.unstubAllGlobals();
  });

  it('一帧被拆到两个 chunk 时仍能拼回', async () => {
    const onDone = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse(['event: progress\ndata: {"status":"plan', 'ning"}\n\nevent: completed\ndata: {"status":"completed"}\n\n']),
      ),
    );

    await streamTask('task-2', 'tk', { onStep: vi.fn(), onDone });

    expect(onDone).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('degraded 也算终态（漏了它会一直转圈）', async () => {
    const onStep = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(sseResponse([frame('progress', { status: 'degraded', message: '降级完成' })])),
    );

    await streamTask('task-3', 'tk', { onStep, onDone });

    expect(onStep).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('failed 走 onDone，不当成进度', async () => {
    const onStep = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sseResponse([frame('failed', { status: 'failed', message: '炸了' })])));

    await streamTask('task-4', 'tk', { onStep, onDone });

    expect(onStep).not.toHaveBeenCalled();
    expect(onDone.mock.calls[0][0]).toMatchObject({ status: 'failed', message: '炸了' });
    vi.unstubAllGlobals();
  });

  it('非 2xx 直接抛错', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sseResponse([], 500)));

    await expect(streamTask('task-5', 'tk', { onStep: vi.fn(), onDone: vi.fn() })).rejects.toThrow('进度连接失败（HTTP 500）');

    vi.unstubAllGlobals();
  });

  it('请求带上 Bearer 与 Accept 头', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([frame('completed', { status: 'completed' })]));
    vi.stubGlobal('fetch', fetchMock);

    await streamTask('task-6', 'my-token', { onStep: vi.fn(), onDone: vi.fn() });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer my-token');
    expect(headers.Accept).toBe('text/event-stream');
    vi.unstubAllGlobals();
  });

  it('流结束却没有终态事件时抛错（否则页面永远转圈）', async () => {
    const onStep = vi.fn();
    const onDone = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          frame('progress', { status: 'checking_intent', message: '正在检查请求意图和安全边界' }),
        ]),
      ),
    );

    await expect(streamTask('task-7', 'tk', { onStep, onDone })).rejects.toThrow('进度连接已断开');

    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
