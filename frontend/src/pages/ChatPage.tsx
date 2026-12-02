import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '../api/types';
import AppShell from '../components/AppShell';
import FeedbackLine from '../components/FeedbackLine';
import LoginCard from '../components/LoginCard';
import { useToast } from '../components/ToastProvider';
import { useChatSession } from '../hooks/useChatSession';
import { useSession } from '../session';
import { extractOrderId } from '../utils/order';

export default function ChatPage() {
  const { session, signOut } = useSession();

  return (
    <AppShell
      session={session}
      onSignOut={signOut}
      section="客户服务"
      title="客户对话"
      eyebrow="Service Desk"
      description="意图识别 → 知识检索 → 工具调用 → 人工审核"
    >
      <p className="notice">
        本演示只更新原型数据库中的订单状态，<b>未接入实际支付退款</b>。退款类请求会进入「人工审核」，请用管理员账号在{' '}
        <Link to="/review">
          审核工作台
        </Link>{' '}
        完成批准/驳回，再回到本页查看结果。
      </p>
      {session ? (
        <ChatWorkspace session={session} />
      ) : (
        <LoginCard title="登录" hint="演示客户账号 user1" submitLabel="进入对话" />
      )}
    </AppShell>
  );
}

/** 只剩输入框与渲染，状态机都在 useChatSession 里。 */
function ChatWorkspace({ session }: { session: Session }) {
  const [topic, setTopic] = useState('');
  const [orderId, setOrderId] = useState('');
  const chat = useChatSession(session);
  const { toast } = useToast();
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [chat.messages, chat.steps]);

  function handleSend() {
    const text = topic.trim();
    if (!text || chat.busy) return;

    // 用户常常只把单号写在正文里而忘了填输入框，而工单绑定靠的是 order_id 字段
    const typed = orderId.trim();
    const detected = typed ? '' : (extractOrderId(text) ?? '');
    const order = typed || detected;
    if (detected) {
      setOrderId(detected);
      toast(`已识别单号 ${detected}，本工单将自动关联该订单`, 'info');
    }

    setTopic('');
    void chat.send(text, order);
  }

  return (
    <>
      <section className="card chat">
        <div className="chat-head">
          <span className="avatar">e</span>
          <div>
            <h2>Echo 售后助手</h2>
            <div className="hint">订单与售后问题，我们一起处理。</div>
          </div>
        </div>
        <div className="messages" ref={scroller}>
          {chat.messages.length === 0 ? (
            <p className="empty">
              还没有对话。试试：<code>我要申请退款，订单号 ORD-512ECDF5</code>（`user1` 名下的 paid 订单）
            </p>
          ) : null}

          {chat.messages.map((msg) => (
            <div key={msg.id} className={`msg ${msg.kind}`}>
              {msg.text}
              {msg.extra ? <small>{msg.extra}</small> : null}
            </div>
          ))}

          {chat.steps ? (
            <div className="thinking">
              <div className="head">
                <span className="spinner" />
                <span>客服 Agent 处理中…</span>
              </div>
              <ul className="steps">
                {chat.steps.map((step) => (
                  <li key={step.id}>{step.text}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="composer">
          <div className="meta">
            <input
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
              placeholder="关联订单号（留空则自动从消息中识别）"
              aria-label="关联订单号"
            />
            <span className="hint">单次提问 ≤ 100 字</span>
            {chat.ticket ? (
              <span className="chip">
                工单 #{chat.ticket}
                <button type="button" onClick={() => void chat.lookupReview(chat.ticket)}>
                  查审核进度
                </button>
              </span>
            ) : null}
          </div>
          <div className="send-row">
            <input
              value={topic}
              maxLength={100}
              placeholder="例如：我要申请退款，订单号 E3-DEMO-A88BC31B0D76"
              aria-label="提问内容"
              onChange={(event) => setTopic(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  handleSend();
                }
              }}
            />
            <button type="button" onClick={handleSend} disabled={chat.busy}>
              发送
            </button>
          </div>
        </div>
      </section>

      <FeedbackLine feedback={chat.feedback} />
    </>
  );
}
