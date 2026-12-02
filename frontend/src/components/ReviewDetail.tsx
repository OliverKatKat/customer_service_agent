import type { ReviewDetailResponse } from '../api/types';

interface Props {
  detail: ReviewDetailResponse;
  reason: string;
  approvalCode: string;
  busy: boolean;
  onReasonChange: (value: string) => void;
  onCodeChange: (value: string) => void;
  onDecide: (action: 'approve' | 'reject') => void;
}

/** 处理进度文案：原 review.html 里是一串三元表达式，这里抽成显式函数。 */
function processingLabel(detail: ReviewDetailResponse): string {
  if (detail.processing_state === 'completed') return '原型退款已完成';
  if (detail.processing_state === 'needs_attention') return '自动恢复未完成，请人工核查';
  if (detail.processing_state === 'processing') return '批准后处理中';
  return detail.review.status === 'rejected' ? '已驳回' : '等待人工审核';
}

export default function ReviewDetail({
  detail,
  reason,
  approvalCode,
  busy,
  onReasonChange,
  onCodeChange,
  onDecide,
}: Props) {
  const { review, evidence, audit } = detail;

  const fields: Array<[string, string | number]> = [
    ['状态', review.status],
    ['工单号', review.ticket_id],
    ['客户', review.customer_id],
    ['订单号', review.order_id],
    ['申请金额', `¥${review.amount.toFixed(2)}`],
    ['订单状态', evidence.order_status],
    ['工单状态', evidence.ticket_status],
    ['审核版本', review.version],
    ['处理进度', processingLabel(detail)],
  ];
  if (detail.recovery_attempts) fields.push(['恢复尝试', detail.recovery_attempts]);

  return (
    <>
      <h2>审核 #{review.review_id}</h2>

      <div className="details">
        {fields.map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="evidence">
        <h3>核对依据</h3>
        <div>申请说明：{review.reason || '—'}</div>
        <div>工单标题：{evidence.ticket_title || '—'}</div>
        <div>客户描述：{evidence.ticket_description || '—'}</div>
        <div>订单金额：¥{evidence.order_amount ?? '—'}</div>
      </div>

      {review.status === 'pending' ? (
        <div className="stack">
          <div>
            <label htmlFor="decision-reason">审核理由（驳回时必填）</label>
            <textarea
              id="decision-reason"
              maxLength={500}
              value={reason}
              onChange={(event) => onReasonChange(event.target.value)}
              placeholder="核对订单、证据后填写结论"
            />
          </div>
          <div>
            <label htmlFor="approval-code">管理员二次审批凭据（至少 16 位）</label>
            <input
              id="approval-code"
              type="password"
              autoComplete="off"
              minLength={16}
              value={approvalCode}
              onChange={(event) => onCodeChange(event.target.value)}
            />
            {approvalCode.length > 0 && approvalCode.length < 16 ? (
              <small className="hint error-hint">当前 {approvalCode.length} 位，后端要求至少 16 位</small>
            ) : null}
          </div>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => onDecide('approve')}>
              批准放行
            </button>
            <button type="button" className="danger" disabled={busy} onClick={() => onDecide('reject')}>
              驳回
            </button>
          </div>
        </div>
      ) : (
        <p>
          处理人：{review.decision_actor_id || '—'}；原因：{review.decision_reason || '—'}
        </p>
      )}

      <h3>审计记录</h3>
      {audit.map((event, index) => (
        <div key={`${event.created_at}-${event.action}-${index}`} className="audit">
          {event.created_at} · {event.action} · {event.actor_id}
          {event.reason ? ` · ${event.reason}` : ''}
        </div>
      ))}
    </>
  );
}
