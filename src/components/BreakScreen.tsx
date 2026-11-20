"use client";

import { useEffect, useState } from "react";
import { Boxes, DoorOpen, ScrollText } from "lucide-react";

interface Props {
  activityName: string;
  /** 本场开始的参照时间：最早一笔成交，没有成交时用活动创建时间 */
  startedAt: number | null;
  onShelf: () => void;
  onAudit: () => void;
  onResume: () => void;
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const pad = (n: number) => String(n).padStart(2, "0");

/** 屏保只报分钟和小时，秒级进度在这里没有意义 */
function passed(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes} 分钟`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

/** 休息期间的整屏灰色屏保：报时、报本场已进行多久，只留三个出口 */
export default function BreakScreen({ activityName, startedAt, onShelf, onAudit, onResume }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const d = new Date(now);
  const start = startedAt === null ? null : new Date(startedAt);

  return (
    <div className="break-stage" role="status" aria-label={`${activityName} 休息中`}>
      <div className="break-tag">休息中 · 暂停售货</div>
      <div className="break-clock">
        {pad(d.getHours())}:{pad(d.getMinutes())}:{pad(d.getSeconds())}
      </div>
      <div className="break-line">
        {d.getFullYear()}-{pad(d.getMonth() + 1)}-{pad(d.getDate())} {WEEKDAYS[d.getDay()]} ·{" "}
        {activityName}
      </div>
      <div className="break-line">
        {start
          ? `本场开始 ${pad(start.getHours())}:${pad(start.getMinutes())} · 已过 ${passed(
              Math.max(0, now - start.getTime()),
            )}`
          : "本场还没有开始售货"}
      </div>

      <div className="break-actions">
        <button type="button" className="break-btn" onClick={onShelf}>
          <Boxes size={22} strokeWidth={2.2} />
          货架管理
        </button>
        <button type="button" className="break-btn" onClick={onAudit}>
          <ScrollText size={22} strokeWidth={2.2} />
          审计记录
        </button>
        <button type="button" className="break-btn break-btn-primary" onClick={onResume}>
          <DoorOpen size={22} strokeWidth={2.2} />
          恢复营业
        </button>
      </div>
    </div>
  );
}
