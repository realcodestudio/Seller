import { invokeTauri, isDesktop } from "./desktop";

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

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * 存文件：网页端走浏览器下载，桌面端弹系统保存框写到用户选的位置。
 * 返回给界面显示的名字；桌面端用户取消时返回 null。
 */
export async function saveBytes(
  fileName: string,
  bytes: Uint8Array,
  mime: string,
): Promise<string | null> {
  if (isDesktop()) {
    const saved = await invokeTauri("save_file", {
      filename: fileName,
      base64: bytesToBase64(bytes),
    });
    return typeof saved === "string" ? saved : null;
  }

  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return fileName;
}
