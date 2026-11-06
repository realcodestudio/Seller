"use client";

import { useEffect, useState } from "react";
import { MonitorOff, MousePointerClick } from "lucide-react";

/**
 * 窗口失焦遮罩：只有在扫码枪待机时，焦点跑掉才有代价（扫码进不来），
 * 所以一旦切到别的窗口/点到屏幕外，整屏压暗并挡住误触，点回来即恢复。
 * 由活动设置里的「扫码枪模式」和「焦点检测」两个开关共同决定是否需要压暗。
 */
export default function FocusVeil({ enabled }: { enabled: boolean }) {
  const [blurred, setBlurred] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setBlurred(false);
      return;
    }
    const lose = () => setBlurred(true);
    const regain = () => setBlurred(!document.hasFocus());
    const onHide = () => (document.hidden ? lose() : regain());
    setBlurred(!document.hasFocus());
    window.addEventListener("blur", lose);
    window.addEventListener("focus", regain);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("blur", lose);
      window.removeEventListener("focus", regain);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [enabled]);

  if (!enabled || !blurred) return null;

  return (
    <div
      className="veil"
      role="status"
      onClick={() => setBlurred(!document.hasFocus())}
    >
      <div className="veil-card">
        <MonitorOff size={44} strokeWidth={2.2} />
        <div className="t-display">窗口未聚焦</div>
        <div className="t-body" style={{ opacity: 0.85 }}>
          扫码枪此刻不会输入，购物车与记录也不会误触
        </div>
        <div className="veil-hint">
          <MousePointerClick size={20} strokeWidth={2.4} />
          点屏幕任意位置回到前台
        </div>
      </div>
    </div>
  );
}
