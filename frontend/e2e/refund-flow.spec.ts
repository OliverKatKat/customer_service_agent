import { expect, test } from '@playwright/test';

/**
 * 完整链路：客户提问（真实 LLM）→ 生成审核单 → 管理员批准 → 退款执行 → 状态落地。
 *
 * 需要一张「paid 且尚未进审核」的订单，通过环境变量传入：
 *   E2E_ORDER_ID=ORD-1CF2C976 pnpm test:e2e
 * 不传则整个文件 skip（避免每次 CI 都打 LLM、也避免重复消耗订单）。
 */
const ORDER = process.env.E2E_ORDER_ID;
const APPROVAL_CODE = process.env.E2E_APPROVAL_CODE ?? 'DEMO-APPROVAL-2026';
const ADMIN = { username: 'admin', password: 'secure_password' };
const CUSTOMER = { username: 'user1', password: '123456' };

test.skip(!ORDER, '需要 E2E_ORDER_ID（一张 paid 且未进审核的订单）');

test('客户提交退款 → 管理员批准 → 状态流转', async ({ page }) => {
  test.setTimeout(300_000);

  // 1) 客户登录并提交
  await page.goto('/chat');
  await page.locator('#username').fill(CUSTOMER.username);
  await page.locator('#password').fill(CUSTOMER.password);
  await page.getByRole('button', { name: '进入对话' }).click();
  await expect(page.locator('.chat')).toBeVisible();

  // 订单号输入框故意留空，验证「从消息里自动识别单号」
  await page.getByLabel('提问内容').fill(`我要申请退款，订单号 ${ORDER}`);
  await page.getByRole('button', { name: '发送' }).click();

  // SSE 进度块出现
  await expect(page.locator('.thinking')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.toast')).toContainText(`已识别单号 ${ORDER}`, { timeout: 15_000 });

  // 等 Agent 回复（真实 LLM，通常 5~20s）
  const reply = page.locator('.msg.agent').last();
  await expect(reply).toContainText('审核', { timeout: 120_000 });
  await expect(page.locator('.thinking')).toHaveCount(0, { timeout: 30_000 });

  // 工单号 chip：#NNNN
  const chip = page.locator('.chip').first();
  await expect(chip).toBeVisible();
  const chipText = (await chip.innerText()) ?? '';
  const ticketId = /#(\d+)/.exec(chipText)?.[1];
  expect(ticketId, `工单号未能从 "${chipText}" 中解析`).toBeTruthy();

  // 2) 管理员登录并批准
  await page.goto('/review');
  await page.locator('#username').fill(ADMIN.username);
  await page.locator('#password').fill(ADMIN.password);
  await page.getByRole('button', { name: '进入工作台' }).click();
  await expect(page.getByRole('heading', { name: '审核队列' })).toBeVisible();

  const target = page.locator('button.review').filter({ hasText: `工单 ${ticketId}` }).first();
  await expect(target).toBeVisible({ timeout: 25_000 });
  await target.click();

  await expect(page.getByRole('heading', { name: /审核 #\d+/ })).toBeVisible();
  await expect(page.getByText(`工单号`)).toBeVisible();

  await page.locator('#decision-reason').fill('e2e：核对订单与证据后批准');
  await page.locator('#approval-code').fill(APPROVAL_CODE);
  await page.getByRole('button', { name: '批准放行' }).click();

  // 3) 结果：toast + 详情状态
  await expect(page.locator('.toast.success')).toContainText('已批准', { timeout: 30_000 });
  await expect(page.getByText('approved', { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  // 4) 退款执行进度（后端 recovery 可能需要几轮轮询，最多等 90s）
  await expect(page.getByText('原型退款已完成')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('refunded', { exact: true }).first()).toBeVisible();
});
