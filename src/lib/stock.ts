import type { CartLine, Product, SaleRecord } from "./types";

/** 一行卖出记录归到哪件货：单次特殊价那行记的是原商品 */
export const originalId = (line: CartLine): string => line.sourceId ?? line.productId;

/** 已售件数：结存靠现存记录现算，所以删掉一笔记录，那几件自己就回到库存里 */
export function soldCounts(records: SaleRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const record of records) {
    for (const line of record.lines) {
      const id = originalId(line);
      out[id] = (out[id] ?? 0) + line.qty;
    }
  }
  return out;
}

export interface StockView {
  /** 没录进货数就不计库存 */
  tracked: boolean;
  sold: number;
  /** 结存，卖超了会是负数，界面照实显示 */
  left: number;
  soldOut: boolean;
}

/** 报表里下架的货只有件数，没有 Product，所以进货数单独传 */
export function stockViewOf(stock: number | undefined, sold: number): StockView {
  if (typeof stock !== "number" || !Number.isFinite(stock)) {
    return { tracked: false, sold, left: 0, soldOut: false };
  }
  const left = Math.floor(stock) - sold;
  return { tracked: true, sold, left, soldOut: left <= 0 };
}

export function stockView(product: Product, sold: number): StockView {
  return stockViewOf(product.stock, sold);
}

/** 购物车已经占住的件数，同一件货的单次价那行也一起算 */
export const inCartQty = (cart: CartLine[], productId: string): number =>
  cart
    .filter((line) => originalId(line) === productId)
    .reduce((sum, line) => sum + line.qty, 0);

/** 还能再拿几件：结存先减去车上占住的 */
export const freeQty = (left: number, inCart: number): number => left - inCart;

export interface StockLine {
  name: string;
  view: StockView;
  /** 货已经从货架删了，卖出记录里还留着件数 */
  gone: boolean;
}

/** 结存清单：货架顺序在前，录过进货数或卖过的都上榜 */
export function stockLines(products: Product[], records: SaleRecord[]): StockLine[] {
  const sold = soldCounts(records);
  const lines: StockLine[] = [];
  products.forEach((p) => {
    const view = stockView(p, sold[p.id] ?? 0);
    if (view.tracked || view.sold > 0) lines.push({ name: p.name, view, gone: false });
  });

  const shelf = new Set(products.map((p) => p.id));
  const gone = new Map<string, string>();
  records.forEach((r) =>
    r.lines.forEach((l) => {
      const id = originalId(l);
      if (!shelf.has(id) && !gone.has(id)) gone.set(id, l.name);
    }),
  );
  gone.forEach((name, id) => {
    const c = sold[id] ?? 0;
    if (c > 0) lines.push({ name, view: stockViewOf(undefined, c), gone: true });
  });
  return lines;
}

export type StockFlag = "over" | "sold-out" | "untracked" | "gone" | "";

/** 结存表每行的状况，报表和总结页认同一个口径 */
export function stockFlag(line: StockLine): StockFlag {
  if (line.gone) return "gone";
  if (!line.view.tracked) return line.view.sold > 0 ? "untracked" : "";
  if (line.view.left < 0) return "over";
  if (line.view.left === 0) return "sold-out";
  return "";
}

export function stockNote(line: StockLine): string {
  switch (stockFlag(line)) {
    case "gone":
      return "已从货架删除";
    case "untracked":
      return "未录进货";
    case "over":
      return `卖超 ${-line.view.left} 件`;
    case "sold-out":
      return "已售罄";
    default:
      return "";
  }
}
