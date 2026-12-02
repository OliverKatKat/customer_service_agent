import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { Session } from '../api/types';

interface Props {
  session: Session | null;
  onSignOut: () => void;
  /** 面包屑第一段，例如「客户服务」 */
  section: string;
  /** 页面标题，同时也是面包屑第二段 */
  title: string;
  description?: string;
  eyebrow?: string;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/chat', label: '客户对话' },
  { to: '/review', label: '退款审核' },
  { to: '/demo', label: '演示入口' },
] as const;

/**
 * Echo 工作台外壳：左侧栏 + 顶栏 + 页面标题区。
 * 视觉对齐 app/web/assets/app.css 里的 .app-shell / .sidebar / .topbar。
 */
export default function AppShell({
  session,
  onSignOut,
  section,
  title,
  description,
  eyebrow,
  children,
}: Props) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">e</span>
          echo
          <small>回声</small>
        </div>
        <div className="side-subtitle">AFTER-SALES WORKSPACE</div>

        <div className="side-caption">工作空间</div>
        <nav aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              aria-current={undefined}
            >
              {item.label}
            </NavLink>
          ))}
          <a className="nav-link nav-secondary" href="/workbench" target="_blank" rel="noreferrer">
            售后工作台（旧版）
          </a>
        </nav>

        <div className="sidebar-foot">
          {session ? (
            <>
              <b>{session.username}</b>
              {session.tenantId} · {session.role}
              <button type="button" className="logout" onClick={onSignOut}>
                退出登录
              </button>
            </>
          ) : (
            <>
              <b>未登录</b>
              请先在页面中登录
            </>
          )}
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="breadcrumb">
            {section}
            <b>{title}</b>
          </div>
          {session ? (
            <div className="identity-wrap">
              <span className="avatar">{session.username.slice(0, 1).toUpperCase()}</span>
              <div className="identity-text">
                {session.username}
                <small>
                  {session.tenantId} · {session.role}
                </small>
              </div>
            </div>
          ) : null}
        </header>

        <main className="page-content">
          <div className="page-heading">
            <div>
              {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
              <h1>{title}</h1>
              {description ? <p>{description}</p> : null}
            </div>
            <span className="page-tag">合成数据演示</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
