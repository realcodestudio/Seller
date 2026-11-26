import { datedFileName, saveBytes } from "./download";
import { jsonText } from "./zip";
import type { Activity, CartLine, SaleRecord } from "./types";

export const PRESET_KIND = "sellers-activity-preset";
export const PRESET_VERSION = 1;
export const JSON_MIME = "application/json;charset=utf-8";

export interface PresetCounts {
  products: number;
  /** 有图的商品数 */
  images: number;
  /** 录了进货件数的商品数，0 就是这场不计库存 */
  stocked: number;
  categories: number;
  /** 活动头图，0 或 1 张 */
  covers: number;
  /** 顾客屏宣传图 */
  promos: number;
  records: number;
  pieces: number;
  revenue: number;
  /** 核过对的笔数（已核对与异常都算） */
  audited: number;
  /** 写了备注的笔数 */
  noted: number;
  /** 填了支付单号的笔数 */
  payNos: number;
  /** 带整单优惠的笔数，与一共减掉多少 */
  discs: number;
  knocked: number;
  cartLines: number;
  cartPieces: number;
}

export function presetCounts(
  activity: Activity,
  records: SaleRecord[],
  cart: CartLine[],
): PresetCounts {
  return {
    products: activity.products.length,
    images: activity.products.filter((p) => !!p.image).length,
    stocked: activity.products.filter((p) => typeof p.stock === "number").length,
    categories: (activity.categories ?? []).length,
    covers: activity.cover ? 1 : 0,
    promos: (activity.promos ?? []).length,
    records: records.length,
    pieces: records.reduce((sum, r) => sum + r.count, 0),
    revenue: Math.round(records.reduce((sum, r) => sum + r.total, 0) * 100) / 100,
    audited: records.filter((r) => !!r.audit).length,
    noted: records.filter((r) => !!r.note).length,
    payNos: records.filter((r) => !!r.payNo).length,
    discs: records.filter((r) => !!r.disc).length,
    knocked: Math.round(records.reduce((sum, r) => sum + (r.disc?.off ?? 0), 0) * 100) / 100,
    cartLines: cart.length,
    cartPieces: cart.reduce((sum, l) => sum + l.qty, 0),
  };
}

const bundle = (activity: Activity, records: SaleRecord[], cart: CartLine[]) => ({
  format: PRESET_KIND,
  version: PRESET_VERSION,
  exportedAt: new Date().toISOString(),
  activity,
  records,
  cart,
});

/** 单文件 JSON：商品与价格、条码、分类、进货件数、商品图与头图与宣传图（内嵌 data URL）、售出记录、购物车，一份全齐 */
export function buildPresetJson(activity: Activity, records: SaleRecord[], cart: CartLine[]) {
  return jsonText(bundle(activity, records, cart));
}

export function downloadPresetJson(
  activity: Activity,
  records: SaleRecord[],
  cart: CartLine[],
): Promise<string | null> {
  const fileName = `${datedFileName(activity.name, activity.date, "活动预设")}.json`;
  return saveBytes(fileName, buildPresetJson(activity, records, cart), JSON_MIME);
}
