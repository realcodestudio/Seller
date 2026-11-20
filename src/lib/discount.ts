import type { DiscountRule, OrderDiscount } from "./types";

const toCents = (amount: number) => Math.round(amount * 100);
const toYuan = (cents: number) => cents / 100;

/** 常用折数，从减得少到减得多 */
export const RATE_PRESETS = [9.8, 9.5, 9, 8.8, 8.5, 8, 7.5, 7];

/** 打折写「9折」，抹零写「抹到元」，一口价把金额也带上 */
const moneyShort = (amount: number) => `¥${Number(amount.toFixed(2))}`;

export const discountLabel = (rule: DiscountRule) =>
  rule.kind === "rate"
    ? `${rule.rate}折`
    : rule.kind === "price"
      ? `一口价 ${moneyShort(rule.due)}`
      : rule.to === "yuan"
        ? "抹到元"
        : "抹到角";

/** 两条规则是不是同一条，弹窗用它标出当前选中 */
export const sameRule = (a: DiscountRule | null, b: DiscountRule | null) =>
  a === null || b === null
    ? a === b
    : a.kind === b.kind &&
      (a.kind === "rate"
        ? b.kind === "rate" && a.rate === b.rate
        : a.kind === "price"
          ? b.kind === "price" && toCents(a.due) === toCents(b.due)
          : b.kind === "drop" && a.to === b.to);

/** 手输折数只认 0.1～9.9，多一位小数就收进 nearest 角 */
export function parseRate(text: string): number | null {
  const value = Number(text.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(value) || value <= 0 || value >= 10) return null;
  return Math.round(value * 10) / 10;
}

/** 手输金额：一个数字都没有就不算，角分以外的舍到分 */
export function parsePrice(text: string): number | null {
  if (!/\d/.test(text)) return null;
  const value = Number(text.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

/** 应收：打折按分四舍五入，抹零直接把角或分砍掉，一口价最高只能定到原价 */
export function dueOf(base: number, rule: DiscountRule | null): number {
  const cents = toCents(base);
  if (!rule) return toYuan(cents);
  const due =
    rule.kind === "rate"
      ? Math.round((cents * rule.rate) / 10)
      : rule.kind === "price"
        ? Math.min(toCents(rule.due), cents)
        : rule.to === "yuan"
          ? Math.floor(cents / 100) * 100
          : Math.floor(cents / 10) * 10;
  return toYuan(Math.max(0, due));
}

export interface Pricing {
  base: number;
  due: number;
  off: number;
  label: string;
}

export function priceCart(base: number, rule: DiscountRule | null): Pricing {
  const net = toYuan(toCents(base));
  if (!rule) return { base: net, due: net, off: 0, label: "" };
  const due = dueOf(net, rule);
  return { base: net, due, off: toYuan(toCents(net) - toCents(due)), label: discountLabel(rule) };
}

/** 落库只记真减下来的钱，抹零抹出个整数就不留这条 */
export const discountOf = ({ base, off, label }: Pricing): OrderDiscount | undefined =>
  off > 0 ? { base, off, label } : undefined;
