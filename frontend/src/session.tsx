import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { setUnauthorizedHandler } from './api/client';
import type { Session } from './api/types';

/** 会话失效后要显示的一次性提示，交给 LoginCard 消费。 */
export const SESSION_FLASH_KEY = 'csa.session-notice';

interface SessionContextValue {
  session: Session | null;
  signIn: (session: Session) => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * 会话只放内存（和原页面一致：刷新即登出）。
 * 想保留登录态就换成 sessionStorage，但注意这是演示用 token。
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const navigate = useNavigate();

  const signIn = useCallback((next: Session) => setSession(next), []);
  const signOut = useCallback(() => setSession(null), []);

  // 任何接口返回 401（token 过期/被踢）都统一登出并回首页，页面不用自己判。
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setSession(null);
      sessionStorage.setItem(SESSION_FLASH_KEY, '登录状态已失效，请重新登录。');
      navigate('/demo', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  const value = useMemo<SessionContextValue>(
    () => ({ session, signIn, signOut }),
    [session, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession 必须在 <SessionProvider> 内使用');
  return ctx;
}
