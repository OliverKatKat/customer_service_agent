import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useSession } from '../session';

const FEATURES = [
  ['Agent 编排与状态管理', 'LangGraph 意图网关 + 记忆网关 + Planner/Executor，工单级 Checkpoint 持久化，支持中断恢复。'],
  ['人工审核与安全边界', '退款工具复核租户/客户/工单/订单/金额归属，批准前拦截缺少持久记录的承诺。'],
  ['知识与客户记忆', '租户专属手册 + Qdrant 向量库，BM25 与向量混合检索并校验证据编号。'],
  ['测评与闭环', 'LLM-as-a-Judge + Bad Case 分析，隔离环境回归 59/60、违规率 2/21 → 0/21。'],
] as const;

export default function DemoPage() {
  const { session, signOut } = useSession();

  return (
    <AppShell
      session={session}
      onSignOut={signOut}
      section="总览"
      title="演示入口"
      eyebrow="Demo"
      description="面向售后退款与知识咨询的智能客服：身份隔离、人工审核、状态恢复与安全边界"
    >
      <p className="notice">
        本演示只更新原型数据库中的订单状态，<b>未接入实际支付退款</b>。退款类请求会进入人工审核链路。
      </p>

      <div className="cards">
        <Link className="card" to="/chat">
          <h2>客户对话</h2>
          <p>以客户身份提问，实时查看 Agent 的意图识别、知识检索、工具调用与最终答复。退款请求会进入人工审核。</p>
          <span className="go">进入对话 →</span>
        </Link>
        <Link className="card" to="/review">
          <h2>退款审核</h2>
          <p>以管理员身份查看待审核的退款请求，核对订单/金额/审计记录，执行批准或驳回（含二次审批凭据）。</p>
          <span className="go">进入审核 →</span>
        </Link>
        <a className="card" href="/workbench" target="_blank" rel="noreferrer">
          <h2>售后工作台（旧版）</h2>
          <p>案件处理、待办列表与 AI 审核材料助手，仍是 vanilla 页面，用于对照与完整工作台流程。</p>
          <span className="go">打开旧版 →</span>
        </a>
      </div>

      <h2>核心能力</h2>
      <div className="features">
        {FEATURES.map(([title, detail]) => (
          <div className="feature" key={title}>
            <b>{title}</b>
            <span>{detail}</span>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
