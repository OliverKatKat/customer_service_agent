import type { TaskEvent } from './types';

export interface StreamHandlers {
  /** 中间进度事件：意图识别 / 知识检索 / 工具调用…… */
  onStep: (event: TaskEvent) => void;
  /** 终态事件：completed / degraded / failed */
  onDone: (event: TaskEvent) => void;
}

/**
 * 消费 GET /api/v1/task/{task_id}/events。
 *
 * 为什么不用 EventSource：它不能带 Authorization 头，而这个接口是要鉴权的。
 * 所以只能 fetch + ReadableStream 手工解析 text/event-stream。
 * 解析逻辑与 app/web/chat.html 里的 streamTask 保持一致（按 \n\n 切帧、event:/data: 两行）。
 */
export async function streamTask(
  taskId: string,
  token: string,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`/api/v1/task/${encodeURIComponent(taskId)}/events`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`进度连接失败（HTTP ${response.status}）`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        let event = 'message';
        let data = '';

        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }

        if (!data) continue;

        let payload: TaskEvent;
        try {
          payload = JSON.parse(data) as TaskEvent;
        } catch {
          continue;
        }

        if (event === 'completed' || payload.status === 'completed' || payload.status === 'degraded') {
          finished = true;
          handlers.onDone(payload);
          return;
        }
        if (event === 'failed' || payload.status === 'failed') {
          finished = true;
          handlers.onDone(payload);
          return;
        }

        handlers.onStep(payload);
      }
    }

    // 流读完了却没收到终态：后端可能在发布终态前断流（重启/熔断/连接超时）。
    // 不抛错的话页面会永远停在「处理中」，这是之前踩到的真 bug。
    if (!finished) {
      throw new Error('进度连接已断开（未收到终态事件），请稍后查询工单进度或重新发送');
    }
  } finally {
    // 提前 return 时也要把连接收掉，否则浏览器会一直挂着这条 SSE
    try {
      await reader.cancel();
    } catch {
      /* 已经关闭，忽略 */
    }
  }
}
