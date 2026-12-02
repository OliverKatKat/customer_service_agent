import { Navigate, Route, Routes } from 'react-router-dom';
import ChatPage from './pages/ChatPage';
import DemoPage from './pages/DemoPage';
import ReviewPage from './pages/ReviewPage';

/**
 * 路由与后端的三个 GET 端点一一对应：
 * /demo → demo.html、/chat → chat.html、/review → review.html
 * 生产环境由 FastAPI 的 catch-all 兜底返回 index.html（见 README 的挂载补丁）。
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/demo" replace />} />
      <Route path="/demo" element={<DemoPage />} />
      <Route path="/chat" element={<ChatPage />} />
      <Route path="/review" element={<ReviewPage />} />
      <Route path="*" element={<Navigate to="/demo" replace />} />
    </Routes>
  );
}
