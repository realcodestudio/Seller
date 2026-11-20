"use client";

import { useEffect, useRef } from "react";

interface Props {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

const HOLD_MS = 900;
const MS_PER_PX = 26;

/** 一行放不下的文字自己来回跑马，不用人去拖；放得下就一动不动 */
export default function MarqueeText({ className = "", style, children }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    const track = trackRef.current;
    if (!box || !track) return;

    let anim: Animation | null = null;
    let distance = 0;

    const setup = () => {
      const need = track.offsetWidth - box.clientWidth;
      // 差几个像素的就不折腾了，跑起来反而像抖
      if (need <= 6) {
        anim?.cancel();
        anim = null;
        return;
      }
      // 宽度没变就别重建动画，否则父级每次刷新文字都要从头跑
      if (anim && Math.abs(need - distance) <= 1) return;
      anim?.cancel();
      distance = need;
      const run = need * MS_PER_PX;
      const total = 2 * (HOLD_MS + run);
      anim = track.animate(
        [
          { transform: "translateX(0px)", offset: 0, easing: "linear" },
          { transform: "translateX(0px)", offset: HOLD_MS / total, easing: "ease-in-out" },
          { transform: `translateX(${-need}px)`, offset: (HOLD_MS + run) / total, easing: "linear" },
          { transform: `translateX(${-need}px)`, offset: (2 * HOLD_MS + run) / total, easing: "ease-in-out" },
          { transform: "translateX(0px)", offset: 1 },
        ],
        { duration: total, iterations: Infinity },
      );
    };

    setup();
    const ro = new ResizeObserver(setup);
    ro.observe(box);
    ro.observe(track);
    return () => {
      ro.disconnect();
      anim?.cancel();
    };
  }, []);

  return (
    <div ref={boxRef} className={`marquee ${className}`} style={style}>
      <span ref={trackRef}>{children}</span>
    </div>
  );
}
