import { expect, test } from '@playwright/test';

const ADMIN = { username: 'admin', password: 'secure_password' };
const CUSTOMER = { username: 'user1', password: '123456' };

async function loginAsAdmin(page: import('@playwright/test').Page) {
  await page.goto('/review');
  await page.locator('#username').fill(ADMIN.username);
  await page.locator('#password').fill(ADMIN.password);
  await page.getByRole('button', { name: '进入工作台' }).click();
  await expect(page.getByRole('heading', { name: '审核队列' })).toBeVisible();
}

test.describe('登录', () => {
  test('未登录直接访问 /chat 显示登录卡片', async ({ page }) => {
    await page.goto('/chat');
    await expect(page.getByRole('heading', { name: '登录' })).toBeVisible();
    await expect(page.locator('#username')).toBeVisible();
    await expect(page.locator('.chat')).toHaveCount(0);
  });

  test('密码错误时展示后端文案且停留在登录页', async ({ page }) => {
    await page.goto('/review');
    await page.locator('#username').fill(ADMIN.username);
    await page.locator('#password').fill('definitely-wrong');
    await page.getByRole('button', { name: '进入工作台' }).click();

    await expect(page.locator('.feedback.error')).toContainText('用户名或密码错误');
    await expect(page.locator('#username')).toBeVisible();
  });

  test('客户登录后能看到对话区', async ({ page }) => {
    await page.goto('/chat');
    await page.locator('#username').fill(CUSTOMER.username);
    await page.locator('#password').fill(CUSTOMER.password);
    await page.getByRole('button', { name: '进入对话' }).click();

    await expect(page.locator('.chat')).toBeVisible();
    await expect(page.getByPlaceholder('关联订单号（留空则自动从消息中识别）')).toBeVisible();
  });
});

test.describe('审核台', () => {
  test('队列加载出条目，点开能看到证据与审计', async ({ page }) => {
    await loginAsAdmin(page);

    const first = page.locator('button.review').first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();

    await expect(page.getByRole('heading', { name: /审核 #\d+/ })).toBeVisible();
    await expect(page.getByText('核对依据')).toBeVisible();
    await expect(page.getByText('审计记录')).toBeVisible();
  });

  test('切换筛选会清空右侧详情（修过的错位 bug）', async ({ page }) => {
    await loginAsAdmin(page);

    const first = page.locator('button.review').first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();
    await expect(page.getByRole('heading', { name: /审核 #\d+/ })).toBeVisible();

    await page.locator('#state-filter').selectOption('rejected');
    await expect(page.locator('.empty')).toContainText('请选择左侧审核请求');
  });

  test('375px 窄屏：打开详情只剩详情页，可返回队列', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 780 });
    await loginAsAdmin(page);

    const first = page.locator('button.review').first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();

    const back = page.getByRole('button', { name: '← 返回队列' });
    await expect(back).toBeVisible();
    // 列表被 CSS 隐藏
    await expect(page.getByRole('heading', { name: '审核队列' })).toBeHidden();

    await back.click();
    await expect(page.getByRole('heading', { name: '审核队列' })).toBeVisible();
  });

  test('审批码不足 16 位时给出提示', async ({ page }) => {
    await loginAsAdmin(page);

    const first = page.locator('button.review').first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();

    await page.locator('#approval-code').fill('888888');
    await expect(page.getByText('当前 6 位，后端要求至少 16 位')).toBeVisible();
  });
});
