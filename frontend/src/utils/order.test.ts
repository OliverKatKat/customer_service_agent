import { describe, expect, it } from 'vitest';
import { extractOrderId } from './order';

describe('extractOrderId', () => {
  it('从中文句子里抠出单号', () => {
    expect(extractOrderId('我要申请退款，订单号 ORD-B3C2A8D8')).toBe('ORD-B3C2A8D8');
  });

  it('单号和中文紧贴也能识别', () => {
    expect(extractOrderId('订单号ORD-512ECDF5请处理')).toBe('ORD-512ECDF5');
  });

  it('小写单号统一转大写', () => {
    expect(extractOrderId('ord-1cf2c976 退款')).toBe('ORD-1CF2C976');
  });

  it('没有单号返回 null', () => {
    expect(extractOrderId('帮我看看这个订单怎么还没到')).toBeNull();
    expect(extractOrderId('ORD- 不完整')).toBeNull();
  });
});
