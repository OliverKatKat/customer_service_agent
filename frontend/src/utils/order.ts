/** 从自然语言里抠出订单号，例如「我要申请退款，订单号 ORD-B3C2A8D8」。 */
const ORDER_PATTERN = /\bORD-[A-Z0-9]{6,}\b/i;

export function extractOrderId(text: string): string | null {
  const match = text.match(ORDER_PATTERN);
  return match ? match[0].toUpperCase() : null;
}
