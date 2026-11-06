import { datedFileName, saveBytes } from "./download";
import { buildRecordsWorkbook, XLSX_MIME } from "./export-xlsx";
import { buildZip, jsonText, text, type ZipEntry } from "./zip";
import type { Activity, CartLine, SaleRecord } from "./types";

export const PRESET_KIND = "sellers-activity-preset";
export const PRESET_VERSION = 1;
export const JSON_MIME = "application/json;charset=utf-8";
export const ZIP_MIME = "application/zip";

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/svg+xml": "svg",
};

/** data URL → 独立图片文件；外链图片原样保留 */
function decodeImage(dataUrl: string): { bytes: Uint8Array; ext: string } | null {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  const ext = MIME_EXT[(match[1] || "").toLowerCase()] ?? "bin";
  if (match[2]) {
    try {
      const binary = atob(match[3]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return { bytes, ext };
    } catch {
      return null;
    }
  }
  return { bytes: text(decodeURIComponent(match[3])), ext: ext === "bin" ? "txt" : ext };
}

function createImagePool() {
  const pool = new Map<string, { path: string; bytes: Uint8Array }>();
  return {
    /** 返回包内路径；不是 data URL 就原样还回来 */
    ref(dataUrl: string): string {
      if (!dataUrl) return "";
      const known = pool.get(dataUrl);
      if (known) return known.path;
      const image = decodeImage(dataUrl);
      if (!image) return dataUrl;
      const path = `images/${String(pool.size + 1).padStart(2, "0")}.${image.ext}`;
      pool.set(dataUrl, { path, bytes: image.bytes });
      return path;
    },
    entries(): ZipEntry[] {
      return [...pool.values()].map((item) => ({ name: item.path, data: item.bytes }));
    },
    get size(): number {
      return pool.size;
    },
  };
}

const stripLines = (lines: CartLine[], ref: (image: string) => string): CartLine[] =>
  lines.map((line) => ({ ...line, image: ref(line.image) }));

export interface PresetCounts {
  products: number;
  images: number;
  records: number;
  pieces: number;
  revenue: number;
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
    images: activity.products.filter((p) => p.image.startsWith("data:")).length,
    records: records.length,
    pieces: records.reduce((sum, r) => sum + r.count, 0),
    revenue: Math.round(records.reduce((sum, r) => sum + r.total, 0) * 100) / 100,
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

/** 单文件 JSON：商品、图片（内嵌 data URL）、售出记录、购物车，一份全齐 */
export function buildPresetJson(activity: Activity, records: SaleRecord[], cart: CartLine[]) {
  return jsonText(bundle(activity, records, cart));
}

/** 预设包：图片拆成独立文件，附 Excel 报表和说明 */
export function buildPresetArchive(activity: Activity, records: SaleRecord[], cart: CartLine[]) {
  const pool = createImagePool();
  const ref = (image: string) => pool.ref(image);
  const packedActivity: Activity = {
    ...activity,
    products: activity.products.map((p) => ({ ...p, image: ref(p.image) })),
  };
  const packedRecords = records.map((r) => ({ ...r, lines: stripLines(r.lines, ref) }));
  const packedCart = stripLines(cart, ref);
  const counts = presetCounts(activity, records, cart);
  const exportedAt = new Date().toISOString();

  const manifest = {
    format: PRESET_KIND,
    version: PRESET_VERSION,
    exportedAt,
    activity: {
      id: activity.id,
      name: activity.name,
      date: activity.date,
      note: activity.note,
      scannerEnabled: activity.scannerEnabled,
      focusWatch: activity.focusWatch,
    },
    counts,
    files: [
      "manifest.json",
      "activity.json",
      "records.json",
      "cart.json",
      "sales.xlsx",
      "README.txt",
      ...pool.entries().map((entry) => entry.name),
    ],
  };

  const readme = [
    `${activity.name} · 活动预设包`,
    `导出时间：${exportedAt}`,
    "",
    "包内文件：",
    "  activity.json  商品、价格、条码，image 字段已改成 images/ 里的相对路径",
    "  records.json   本场售出记录（含每单明细）",
    "  cart.json      导出那一刻的购物车",
    "  sales.xlsx     售出记录报表，Excel/WPS 直接打开",
    "  images/        商品图原件，重复图片只存一份",
    "  manifest.json  本包清单",
    "",
    "说明：系统目前只把数据存在这台电脑的浏览器里，预设包用于留档和换机核对；",
    "如需还原，可按 activity.json 逐条录入，图片从 images/ 重新选取。",
    "",
  ].join("\r\n");

  return buildZip(
    [
      { name: "manifest.json", data: jsonText(manifest) },
      { name: "activity.json", data: jsonText(packedActivity) },
      { name: "records.json", data: jsonText(packedRecords) },
      { name: "cart.json", data: jsonText(packedCart) },
      { name: "sales.xlsx", data: buildRecordsWorkbook(activity, records) },
      { name: "README.txt", data: text(readme) },
      ...pool.entries(),
    ],
    new Date(),
  );
}

export function downloadPresetJson(activity: Activity, records: SaleRecord[], cart: CartLine[]) {
  const fileName = `${datedFileName(activity.name, activity.date, "活动预设")}.json`;
  return saveBytes(fileName, buildPresetJson(activity, records, cart), JSON_MIME);
}

export function downloadPresetZip(activity: Activity, records: SaleRecord[], cart: CartLine[]) {
  const fileName = `${datedFileName(activity.name, activity.date, "活动预设")}.zip`;
  return saveBytes(fileName, buildPresetArchive(activity, records, cart), ZIP_MIME);
}
