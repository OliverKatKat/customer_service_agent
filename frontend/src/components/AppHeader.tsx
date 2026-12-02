import { NavLink } from 'react-router-dom';
import type { Session } from '../api/types';

interface Props {
  title: string;
  subtitle?: string;
  session: Session | null;
  onSignOut: () => void;
}

const NAV_ITEMS = [
  { to: '/demo', label: '入口' },
  { to: '/chat', label: '客户对话' },
  { to: '/review', label: '审核台' },
] as const;

export default function AppHeader({ title, subtitle, session, onSignOut }: Props) {
  return (
    <header className="app">
      <div className="brand">
        <h1>{title}</h1>
        {subtitle ? <small>{subtitle}</small> : null}
      </div>

      <nav className="nav" aria-label="主导航">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      {session ? (
        <div className="row">
          <span className="who">
            {session.username} · {session.tenantId} · {session.role}
          </span>
          <button type="button" className="text" onClick={onSignOut}>
            退出
          </button>
        </div>
      ) : (
        <span className="who" />
      )}
    </header>
  );
}
