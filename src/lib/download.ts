const ILLEGAL_CHARS = /[\\/:*?"<>|]/g;

export const todayKey = (): string => {
  const now = new Date();
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** 导出文件名统一用「名称-日期」，缺日期就用导出当天 */
export function datedFileName(
  name: string | undefined,
  date: string | undefined,
  fallback = "导出数据",
): string {
  const base = (name ?? "").trim() || fallback;
  const tag = (date ?? "").trim().slice(0, 10) || todayKey();
  return `${base}-${tag}`.replace(ILLEGAL_CHARS, "_");
}

export function saveBytes(fileName: string, bytes: Uint8Array, mime: string): string {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}
