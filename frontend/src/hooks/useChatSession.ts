import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import { streamTask } from '../api/sse';
import type { Session, SubmitResponse, TaskEvent, TicketReviewResponse } from '../api/types';
import type { FeedbackState } from '../types/ui';

export type ChatMsgKind = 'user' | 'agent' | 'error';

export interface ChatMsg {
  id: number;
  kind: ChatMsgKind;
  text: string;
  extra?: string;
}

export interface ChatStep {
  id: number;
  text: string;
}

let seq = 0;
function nextId(): number {
  seq += 1;
  return seq;
}

/** 单次对话的最长等待时间；超过就中断并提示，避免页面永久停在「处理中」。 */
const STREAM_TIMEOUT_MS = 150_000;

function isAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: string }).name === 'AbortError';
}

/**
 * 对话页的状态机：idle → submitting → streaming → completed | failed。
 * 页面只负责输入框和渲染，这里负责消息、进度步骤、工单号、中断和错误。
 */
export function useChatSession(session: Session) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [steps, setSteps] = useState<ChatStep[] | null>(null);
  const [ticket, setTicket] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ text: '', error: false });
  const abortRef = useRef<AbortController | null>(null);
  const timedOutRef = useRef(false);

  // 卸载（退出登录 / 切页）时中断进行中的 SSE，避免连接悬挂
  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const push = useCallback((kind: ChatMsgKind, text: string, extra?: string) => {
    setMessages((prev) => [...prev, { id: nextId(), kind, text, extra }]);
  }, []);

  const lookupReview = useCallback(
    async (ticketId: string) => {
      try {
        const data = await api<TicketReviewResponse>(
          `/tickets/${encodeURIComponent(ticketId)}/review`,
          {},
          session.token,
        );
        push('agent', data.message, `工单 ${data.ticket_id} · 审核状态 ${data.review_status}`);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          push('agent', '该工单还没有退款审核（普通咨询不进入人工审核）。');
          return;
        }
        const text = errorMessage(error);
        push('error', text);
        setFeedback({ text, error: true });
      }
    },
    [push, session.token],
  );

  /**
   * @param text  用户输入
   * @param order 真正提交给后端的 order_id（已含自动识别结果）
   */
  const send = useCallback(
    async (text: string, order: string) => {
      if (busy) return;

      setBusy(true);
      setFeedback({ text: '', error: false });
      push('user', text, order ? `（订单 ${order}）` : undefined);
      setSteps([]);

      const controller = new AbortController();
      abortRef.current = controller;
      timedOutRef.current = false;

      // 兜底超时：后端若在发布终态前断了（重启/熔断/网关超时），不能让页面一直转圈
      const timer = window.setTimeout(() => {
        timedOutRef.current = true;
        controller.abort();
      }, STREAM_TIMEOUT_MS);

      try {
        const res = await api<SubmitResponse>(
          '/submit',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ topic: text, order_id: order }),
          },
          session.token,
        );

        if (res.ticket_id) setTicket(String(res.ticket_id));

        await streamTask(
          res.task_id,
          session.token,
          {
            onStep: (payload: TaskEvent) => {
              setSteps((prev) => [
                ...(prev ?? []),
                { id: nextId(), text: String(payload.message ?? payload.status ?? '处理中') },
              ]);
            },
            onDone: (payload: TaskEvent) => {
              setSteps(null);
              if (payload.status === 'failed') {
                push('error', String(payload.message ?? payload.result ?? '处理失败'));
                return;
              }
              push('agent', String(payload.result ?? payload.message ?? '处理完成'));
            },
          },
          controller.signal,
        );
      } catch (error) {
        setSteps(null);
        if (isAbort(error)) {
          // 主动中断（切页/退出）静默；超时中断要明确告知
          if (timedOutRef.current) {
            const text = `处理超时（${STREAM_TIMEOUT_MS / 1000} 秒未返回），请稍后查询工单进度或重新发送`;
            push('error', text);
            setFeedback({ text, error: true });
          }
          return;
        }
        const message = errorMessage(error);
        push('error', message);
        setFeedback({ text: message, error: true });
      } finally {
        window.clearTimeout(timer);
        abortRef.current = null;
        setBusy(false);
      }
    },
    [busy, push, session.token],
  );

  return { messages, steps, ticket, busy, feedback, send, lookupReview };
}
