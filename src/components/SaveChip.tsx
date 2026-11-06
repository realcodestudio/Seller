"use client";

import { useEffect, useState } from "react";
import { CloudOff, ShieldCheck } from "lucide-react";
import { onSaveState, retrySaves, saveStatus } from "@/lib/storage";

/** 落盘状态灯：图标 + 颜色说话，红色时可点一下把没写进去的补上 */
export default function SaveChip() {
  const [, bump] = useState(0);

  useEffect(() => onSaveState(() => bump((n) => n + 1)), []);

  const failed = saveStatus() === "failed";

  return (
    <button
      type="button"
      className="badge"
      aria-label={failed ? "有改动没写进本机存储，点击重试" : "改动已写入本机存储"}
      title={
        failed
          ? "本机存储写入失败（多半是空间满了）。清出空间后点这里补写，或先导出预设。"
          : "每次改动都已同步写入本机存储，刷新或意外关闭都不会丢"
      }
      onClick={() => {
        if (failed) retrySaves();
      }}
      style={{
        width: 40,
        height: 40,
        padding: 0,
        background: failed ? "var(--md-error-container)" : "var(--md-surface-container-high)",
        color: failed ? "var(--md-on-error-container)" : "var(--md-outline)",
        cursor: failed ? "pointer" : "default",
      }}
    >
      {failed ? <CloudOff size={20} strokeWidth={2.4} /> : <ShieldCheck size={20} strokeWidth={2.4} />}
    </button>
  );
}
