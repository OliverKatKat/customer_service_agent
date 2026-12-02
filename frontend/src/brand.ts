/**
 * 品牌名单一来源。旧页面（app/web/*.html）用的是「Echo 售后服务」，
 * 新前端统一到同一个名字，避免 README 截图一半一个品牌。
 */
export const BRAND = 'Echo 售后服务';

/** 页面标题：`${title} · ${BRAND}`，与旧页面的 `<title>客户对话 · Echo 售后服务</title>` 对齐。 */
export function pageTitle(title: string): string {
  return `${title} · ${BRAND}`;
}
