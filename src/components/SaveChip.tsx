"use client";

import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
import { onSaveState, retrySaves, saveStatus } from "@/lib/storage";

/** 平时不显示；只有改动没写进本机存储才亮出来，点一下补写 */
export default function SaveChip() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = () => setFailed(saveStatus() === "failed");
    sync();
    return onSaveState(sync);
  }, []);

  if (!failed) return null;

  return (
    <button
      type="button"
      className="badge bar-chip"
      aria-label="有改动未写入本机存储，点击重试"
      title="本机存储写入失败，通常是空间已满，点这里补写"
      onClick={() => void retrySaves()}
      style={{
        background: "var(--md-error-container)",
        color: "var(--md-on-error-container)",
      }}
    >
      <CloudOff />
    </button>
  );
}
