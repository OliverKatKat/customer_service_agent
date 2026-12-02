/**
 * 与后端契约一一对应。来源：app/web/chat.html、app/web/review.html 里实际发出的请求 + 消费的字段。
 * 后端是 FastAPI + Pydantic，字段名就是 snake_case，不要在这里驼峰化。
 */

export interface LoginResponse {
  access_token: string;
  token_type?: string;
  role: string;
  tenant_id: string;
}

/** 前端会话（原页面是几个裸变量，这里集中成一个对象） */
export interface Session {
  token: string;
  role: string;
  tenantId: string;
  username: string;
}

/** POST /api/v1/submit → Celery 任务的句柄 */
export interface SubmitResponse {
  ticket_id: string;
  task_id: string;
}

/** GET /api/v1/task/{task_id}/events 每个 SSE 事件的 data 载荷 */
export interface TaskEvent {
  status?: string;
  message?: string;
  result?: string;
}

/** GET /api/v1/tickets/{ticket_id}/review */
export interface TicketReviewResponse {
  ticket_id: string;
  review_status: string;
  message: string;
}

export type ReviewState = 'pending' | 'approved' | 'rejected';

/** GET /api/v1/reviews?state=&limit= 的列表项 */
export interface ReviewSummary {
  review_id: number;
  ticket_id: string | number;
  order_id: string;
  amount: number;
  status: ReviewState;
}

export interface ReviewListResponse {
  reviews: ReviewSummary[];
}

export interface ReviewModel {
  review_id: number;
  version: number;
  status: ReviewState;
  ticket_id: string | number;
  customer_id: string;
  order_id: string;
  amount: number;
  reason?: string | null;
  decision_actor_id?: string | null;
  decision_reason?: string | null;
}

export interface ReviewEvidence {
  order_status: string;
  ticket_status: string;
  ticket_title?: string | null;
  ticket_description?: string | null;
  order_amount?: number | null;
}

export interface AuditEvent {
  created_at: string;
  action: string;
  actor_id: string;
  reason?: string | null;
}

/** GET /api/v1/reviews/{id} */
export interface ReviewDetailResponse {
  review: ReviewModel;
  evidence: ReviewEvidence;
  processing_state: string;
  recovery_attempts?: number | null;
  audit: AuditEvent[];
}

/** POST /api/v1/reviews/{id}/approve|reject */
export interface DecisionResponse {
  status: 'approved' | 'rejected';
}
