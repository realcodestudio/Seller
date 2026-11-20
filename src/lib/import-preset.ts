import { PRESET_KIND, PRESET_VERSION } from "./export-preset";
import type { Activity, Category, CartLine, Product, SaleRecord } from "./types";

export interface PresetData {
  activity: Activity;
  records: SaleRecord[];
  cart: CartLine[];
  exportedAt: string;
  bytes: number;
  /** 手改过或别的版本导出的字段缺失数，用于提示 */
  patched: number;
}

const str = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const num = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const optStr = (value: unknown) => {
  const text = str(value).trim();
  return text || undefined;
};
const optNum = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function readLine(raw: unknown, index: number, patched: { n: number }): CartLine {
  const item = asObject(raw);
  const price = Math.max(0, num(item.price));
  const qty = Math.max(1, Math.round(num(item.qty, 1)));
  if (typeof item.price !== "number" || typeof item.qty !== "number") patched.n += 1;
  const line: CartLine = {
    productId: str(item.productId) || `line-${index + 1}`,
    name: str(item.name) || "未命名商品",
    price,
    qty,
    image: str(item.image),
  };
  const sourceId = optStr(item.sourceId);
  const listPrice = optNum(item.listPrice);
  if (item.once === true) line.once = true;
  if (sourceId) line.sourceId = sourceId;
  if (listPrice !== undefined) line.listPrice = listPrice;
  return line;
}

/** 读回导出的活动预设 JSON；字段缺漏就地补默认值，坏文件给中文报错 */
export function parsePreset(raw: string, bytes: number): PresetData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("文件不是合法的 JSON");
  }
  const preset = asObject(parsed);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("文件内容不是活动预设");
  }
  const format = str(preset.format);
  if (format && format !== PRESET_KIND) {
    throw new Error("不是 Seller 导出的活动预设文件");
  }
  const version = num(preset.version, 1);
  if (version > PRESET_VERSION) {
    throw new Error(`这份预设出自 v${version}，当前系统支持到 v${PRESET_VERSION}`);
  }

  const rawActivity = asObject(preset.activity);
  if (!preset.activity && Array.isArray(preset.products)) {
    throw new Error(
      "这是 ZIP 包内的 activity.json，图片没有内嵌，无法单独导回",
    );
  }
  const rawProducts = asArray(rawActivity.products);
  if (rawProducts.length === 0) throw new Error("预设里没有任何商品，无法导入");

  const patched = { n: 0 };
  const products: Product[] = rawProducts.map((entry, i) => {
    const item = asObject(entry);
    if (typeof item.price !== "number" || typeof item.name !== "string") patched.n += 1;
    const product: Product = {
      id: str(item.id) || `p-${i + 1}`,
      name: str(item.name) || `商品 ${i + 1}`,
      price: Math.max(0, num(item.price)),
      image: str(item.image),
    };
    const spec = optStr(item.spec);
    const barcode = optStr(item.barcode);
    const basePrice = optNum(item.basePrice);
    const categoryId = optStr(item.categoryId);
    const stock = optNum(item.stock);
    if (spec) product.spec = spec;
    if (barcode) product.barcode = barcode;
    if (basePrice !== undefined) product.basePrice = Math.max(0, basePrice);
    if (categoryId) product.categoryId = categoryId;
    // 进货件数缺字段就是不计库存，跟老预设一个表现
    if (stock !== undefined) product.stock = Math.max(0, Math.floor(stock));
    return product;
  });

  const categories: Category[] = asArray(rawActivity.categories).map((entry, i) => {
    const item = asObject(entry);
    return {
      id: str(item.id) || `c-${i + 1}`,
      name: str(item.name).trim() || `分类 ${i + 1}`,
    };
  });
  const known = new Set(categories.map((c) => c.id));
  for (const product of products) {
    // 分类没导过来就别留着 id，免得商品在页签里凭空消失
    if (product.categoryId && !known.has(product.categoryId)) delete product.categoryId;
  }

  const scannerEnabled = rawActivity.scannerEnabled !== false;
  const activity: Activity = {
    id: str(rawActivity.id) || `a-${Date.now().toString(36)}`,
    name: str(rawActivity.name).trim() || "未命名活动",
    date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(str(rawActivity.date).slice(0, 10))
      ? str(rawActivity.date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    createdAt: str(rawActivity.createdAt) || new Date().toISOString(),
    scannerEnabled,
    categories,
    products,
  };
  if (optStr(rawActivity.note)) activity.note = optStr(rawActivity.note);
  const cover = optStr(rawActivity.cover);
  if (cover) activity.cover = cover;
  const promos = asArray(rawActivity.promos).map(optStr).filter((s): s is string => !!s);
  if (promos.length > 0) activity.promos = promos;
  if (rawActivity.focusWatch === false) activity.focusWatch = false;

  const records: SaleRecord[] = asArray(preset.records).map((entry, i) => {
    const item = asObject(entry);
    const lines = asArray(item.lines).map((line, k) => readLine(line, k, patched));
    const count = Math.max(
      0,
      Math.round(num(item.count, lines.reduce((sum, l) => sum + l.qty, 0))),
    );
    const total = Math.max(
      0,
      num(item.total, Math.round(lines.reduce((sum, l) => sum + l.price * l.qty, 0) * 100) / 100),
    );
    const payment = str(item.payment);
    const audit = item.audit === "ok" || item.audit === "bad" ? item.audit : undefined;
    const cash = asObject(item.cash);
    const given = optNum(cash.given);
    const change = optNum(cash.change);
    const disc = asObject(item.disc);
    const discBase = optNum(disc.base);
    const discOff = optNum(disc.off);
    const record: SaleRecord = {
      id: str(item.id) || `r-${Date.now().toString(36)}-${i}`,
      activityId: str(item.activityId) || activity.id,
      time: str(item.time) || new Date().toISOString(),
      lines,
      count,
      total,
      payment: payment === "alipay" || payment === "cash" ? payment : "wechat",
      orderNo: str(item.orderNo) || `IMP${String(i + 1).padStart(4, "0")}`,
      note: optStr(item.note),
      payNo: optStr(item.payNo),
      audit,
    };
    if (given !== undefined && change !== undefined) record.cash = { given, change };
    // 原价和减免数齐了才认这条优惠，缺数的当没打折
    if (discBase !== undefined && discOff !== undefined && discOff > 0) {
      record.disc = {
        base: Math.max(0, discBase),
        off: Math.min(Math.max(0, discOff), Math.max(0, discBase)),
        label: optStr(disc.label) || "整单优惠",
      };
    }
    return record;
  });

  const cart: CartLine[] = asArray(preset.cart).map((line, i) => readLine(line, i, patched));

  return {
    activity,
    records,
    cart,
    exportedAt: str(preset.exportedAt),
    bytes,
    patched: patched.n,
  };
}

const MB = 1024 * 1024;

export const presetSizeLabel = (bytes: number) =>
  bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
