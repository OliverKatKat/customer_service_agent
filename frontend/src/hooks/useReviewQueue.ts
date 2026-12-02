import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { ReviewListResponse, ReviewState, ReviewSummary, Session } from '../api/types';
import type { FeedbackState } from '../types/ui';
import { POLL_MS } from './constants';

/** 审核队列：按状态筛选 + 8 秒轮询 + 手动刷新。 */
export function useReviewQueue(session: Session) {
  const [filter, setFilter] = useState<ReviewState>('pending');
  const [reviews, setReviews] = useState<ReviewSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState>({ text: '', error: false });

  const load = useCallback(
    async (state: ReviewState) => {
      setLoading(true);
      try {
        const data = await api<ReviewListResponse>(
          `/reviews?state=${encodeURIComponent(state)}&limit=50`,
          {},
          session.token,
        );
        setReviews(data.reviews);
      } catch (error) {
        setFeedback({ text: errorMessage(error), error: true });
      } finally {
        setLoading(false);
      }
    },
    [session.token],
  );

  useEffect(() => {
    void load(filter);
  }, [load, filter]);

  // 轮询用 ref 拿最新 filter，避免每次筛选变化都重建定时器
  const filterRef = useRef(filter);
  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(filterRef.current), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const refresh = useCallback(() => load(filter), [load, filter]);

  return { filter, setFilter, reviews, loading, feedback, setFeedback, refresh };
}
