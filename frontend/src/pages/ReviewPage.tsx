import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api/client';
import type { ReviewState, Session, TicketReviewResponse } from '../api/types';
import AppHeader from '../components/AppHeader';
import FeedbackLine from '../components/FeedbackLine';
import LoginCard from '../components/LoginCard';
import ReviewDetail from '../components/ReviewDetail';
import { useToast } from '../components/ToastProvider';
import { POLL_MS } from '../hooks/constants';
import { useReviewDetail } from '../hooks/useReviewDetail';
import { useReviewQueue } from '../hooks/useReviewQueue';
import { useSession } from '../session';
import type { FeedbackState } from '../types/ui';
import { BRAND } from '../brand';

export default function ReviewPage() {
  const { session, signOut } = useSession();

  return (
    <>
      <AppHeader
        title={BRAND}
        subtitle="退款人工审核工作台 · 按商户身份隔离的本地演示"
        session={session}
        onSignOut={signOut}
      />
      <main className="wide">
        <p className="notice">此演示只更新原型数据库中的订单状态，未接入实际支付退款。审批记录与操作原因会保存在数据库中。</p>

        {!session ? (
          <LoginCard title="登录" submitLabel="进入工作台" />
        ) : session.role === 'admin' ? (
          <AdminWorkspace session={session} />
        ) : (
          <CustomerLookupPanel session={session} />
        )}
      </main>
    </>
  );
}

/** 管理员视图：队列（useReviewQueue）+ 详情（useReviewDetail）两个状态机组合。 */
function AdminWorkspace({ session }: { session: Session }) {
  const queue = useReviewQueue(session);
  const review = useReviewDetail(session, () => void queue.refresh());
  const { toast } = useToast();
  const { clear: clearDetail } = review;

  // 切换筛选必须清空右侧详情，否则会出现「左边是已批准列表、右边显示 pending」的错位
  useEffect(() => {
    clearDetail();
  }, [queue.filter, clearDetail]);

  const feedback = review.feedback.text ? review.feedback : queue.feedback;

  return (
    <>
      <section className={`grid${review.detail ? ' has-detail' : ''}`}>
        <div className="card">
          <div className="row">
            <h2 className="grow">审核队列</h2>
            <button type="button" className="secondary" onClick={() => void queue.refresh()}>
              刷新
            </button>
          </div>

          <label htmlFor="state-filter">状态</label>
          <select
            id="state-filter"
            value={queue.filter}
            onChange={(event) => queue.setFilter(event.target.value as ReviewState)}
          >
            <option value="pending">待审核</option>
            <option value="approved">已批准</option>
            <option value="rejected">已驳回</option>
          </select>

          <p>
            <small>每 8 秒自动刷新列表。点击条目查看证据与审计记录。</small>
          </p>

          {queue.loading && queue.reviews.length === 0 ? (
            <div className="skeleton-list" aria-hidden="true">
              <div className="skeleton-row" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
            </div>
          ) : null}

          {!queue.loading && queue.reviews.length === 0 ? (
            <p className="empty">当前没有此状态的审核请求。</p>
          ) : null}

          {queue.reviews.map((item) => (
            <button
              key={item.review_id}
              type="button"
              className={`review${item.review_id === review.selectedId ? ' selected' : ''}`}
              onClick={() => review.select(item.review_id)}
            >
              <b>
                #{item.review_id} · 工单 {item.ticket_id}
              </b>
              <span>
                {item.order_id} · ¥{item.amount.toFixed(2)} · {item.status}
              </span>
            </button>
          ))}
        </div>

        <div className="card">
          {review.detail ? (
            <button type="button" className="secondary only-mobile" onClick={clearDetail}>
              ← 返回队列
            </button>
          ) : null}

          {review.loading && !review.detail ? (
            <div className="skeleton-detail" aria-hidden="true">
              <div className="skeleton-row title" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
              <div className="skeleton-row tall" />
            </div>
          ) : review.detail ? (
            <ReviewDetail
              detail={review.detail}
              reason={review.reason}
              approvalCode={review.approvalCode}
              busy={review.busy}
              onReasonChange={review.setReason}
              onCodeChange={review.setApprovalCode}
              onDecide={(action) =>
                void review.decide(action).then((status) => {
                  if (status === 'approved') toast('已批准，后台正在继续处理退款', 'success');
                  else if (status === 'rejected') toast('已驳回，订单未修改', 'success');
                })
              }
            />
          ) : (
            <>
              <h2>审核详情</h2>
              <p className="empty">请选择左侧审核请求。</p>
            </>
          )}
        </div>
      </section>

      <FeedbackLine feedback={feedback} />
    </>
  );
}

/** 非管理员视图：只能查自己工单的审核进度（原 customerBox）。 */
function CustomerLookupPanel({ session }: { session: Session }) {
  const [ticketId, setTicketId] = useState('');
  const [lastTicket, setLastTicket] = useState('');
  const [result, setResult] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>({ text: '', error: false });

  const lookup = useCallback(
    async (id: string) => {
      if (!/^\d+$/.test(id)) {
        setFeedback({ text: '请输入有效工单号。', error: true });
        return;
      }
      try {
        const data = await api<TicketReviewResponse>(
          `/tickets/${encodeURIComponent(id)}/review`,
          {},
          session.token,
        );
        setResult(`工单 ${id} · ${data.review_status}\n${data.message}`);
        setFeedback({ text: '', error: false });
      } catch (error) {
        setResult('');
        setFeedback({ text: errorMessage(error), error: true });
      }
    },
    [session.token],
  );

  useEffect(() => {
    if (!lastTicket) return;
    const timer = window.setInterval(() => void lookup(lastTicket), POLL_MS);
    return () => window.clearInterval(timer);
  }, [lastTicket, lookup]);

  return (
    <section className="card row-card">
      <h2>我的退款审核</h2>
      <p>输入你自己的工单号查询审核进度；页面每 8 秒刷新。</p>
      <p className="hint demo-hint">
        当前身份：<code>{session.username}</code>（{session.role}）——只有管理员能看到审核队列。
        要用 <code>admin</code> 登录，请先点右上角「退出」。
      </p>
      <div className="row">
        <div className="grow">
          <label htmlFor="ticket-id">工单号</label>
          <input
            id="ticket-id"
            inputMode="numeric"
            pattern="[0-9]+"
            value={ticketId}
            onChange={(event) => setTicketId(event.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            const id = ticketId.trim();
            setLastTicket(id);
            void lookup(id);
          }}
        >
          查询
        </button>
      </div>
      {result ? <div className="evidence">{result}</div> : null}
      <FeedbackLine feedback={feedback} />
    </section>
  );
}
