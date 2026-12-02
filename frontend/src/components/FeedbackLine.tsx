import type { FeedbackState } from '../types/ui';

export default function FeedbackLine({ feedback }: { feedback: FeedbackState }) {
  if (!feedback.text) return null;
  return (
    <p className={`feedback${feedback.error ? ' error' : ''}`} role="status" aria-live="polite">
      {feedback.text}
    </p>
  );
}
