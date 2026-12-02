import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, errorMessage } from '../api/client';
import type { DecisionResponse, ReviewDetailResponse, Session } from '../api/types';
import type { FeedbackState } from '../types/ui';
import { POLL_MS } from './constants';

/**
 * 审核详情 + 批准/驳回。
 * 关键点：expected_version 防重放；409 说明别人先改过，必须重新拉详情。
 */
export function useReviewDetail(session: Session, onDecided?: () => void) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ReviewDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [approvalCode, setApprovalCode] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>({ text: '', error: false });

  const clear = useCallback(() => {
    setSelectedId(null);
    setDetail(null);
    setReason('');
    setApprovalCode('');
  }, []);

  const load = useCallback(
    async (id: number) => {
      setLoading(true);
      try {
        const data = await api<ReviewDetailResponse>(`/reviews/${id}`, {}, session.token);
        setSelectedId(id);
        setDetail(data);
        setReason('');
        setApprovalCode('');
      } catch (error) {
        setFeedback({ text: errorMessage(error), error: true });
      } finally {
        setLoading(false);
      }
    },
    [session.token],
  );

  const select = useCallback(
    (id: number) => {
      setSelectedId(id);
      void load(id);
    },
    [load],
  );

  // 已批准的审核要持续跟进后端退款执行进度（processing → completed / needs_attention）
  useEffect(() => {
    if (!detail || detail.review.status !== 'approved') return;
    const timer = window.setInterval(() => void load(detail.review.review_id), POLL_MS);
    return () => window.clearInterval(timer);
  }, [detail, load]);

  const decide = useCallback(
    async (action: 'approve' | 'reject'): Promise<'approved' | 'rejected' | null> => {
      if (busy || selectedId == null || !detail) return null;

      if (approvalCode.length < 16) {
        setFeedback({ text: '请填写至少 16 位的管理员二次审批凭据。', error: true });
        return null;
      }
      if (action === 'reject' && reason.trim().length < 3) {
        setFeedback({ text: '驳回理由至少 3 个字符。', error: true });
        return null;
      }

      setBusy(true);
      setFeedback({ text: '', error: false });

      try {
        const result = await api<DecisionResponse>(
          `/reviews/${selectedId}/${action}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              approval_code: approvalCode,
              expected_version: detail.review.version,
              reason: reason.trim(),
            }),
          },
          session.token,
        );

        await load(selectedId);
        return result.status;
      } catch (error) {
        setFeedback({ text: `${errorMessage(error)} 请刷新审核详情后再试。`, error: true });
        if (error instanceof ApiError && error.status === 409) await load(selectedId);
        return null;
      } finally {
        setBusy(false);
        onDecided?.();
      }
    },
    [approvalCode, busy, detail, load, onDecided, reason, selectedId, session.token],
  );

  return {
    selectedId,
    detail,
    loading,
    busy,
    reason,
    approvalCode,
    feedback,
    setReason,
    setApprovalCode,
    setFeedback,
    select,
    clear,
    decide,
  };
}
