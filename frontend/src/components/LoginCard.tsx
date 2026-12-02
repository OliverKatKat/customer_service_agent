import { useState, type FormEvent } from 'react';
import { errorMessage, login } from '../api/client';
import { SESSION_FLASH_KEY, useSession } from '../session';

interface Props {
  title: string;
  /** 输入框 placeholder，用来提示演示账号 */
  hint?: string;
  submitLabel: string;
}

/** 两个旧页面里各有一份几乎相同的登录表单，抽成一个受控组件。 */
export default function LoginCard({ title, hint, submitLabel }: Props) {
  const { signIn } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // 401 全局登出会写一条一次性提示，登录框加载时消费掉（读完即删，刷新不重复）
  const [error, setError] = useState(() => {
    const notice = sessionStorage.getItem(SESSION_FLASH_KEY);
    if (notice) sessionStorage.removeItem(SESSION_FLASH_KEY);
    return notice ?? '';
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    try {
      const data = await login(username.trim(), password);
      signIn({
        token: data.access_token,
        role: data.role,
        tenantId: data.tenant_id,
        username: username.trim(),
      });
      setPassword('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card narrow">
      <h2>{title}</h2>
      <form className="stack" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="username">账号</label>
          <input
            id="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={hint}
            required
          />
        </div>
        <div>
          <label htmlFor="password">密码</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </div>
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
      </form>
      <p className="hint demo-hint">
        演示账号：客户 <code>user1 / 123456</code>　管理员 <code>admin / secure_password</code>
      </p>
      {error ? <p className="feedback error">{error}</p> : null}
    </section>
  );
}
