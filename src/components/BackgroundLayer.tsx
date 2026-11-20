"use client";

import { useEffect } from "react";
import { blurPx, useAppSettings, type BgStatus } from "@/lib/settings";

interface Props {
  onStatus: (status: BgStatus) => void;
}

/** 视口最底层的随机背景图，靠高斯模糊退到内容之后 */
export default function BackgroundLayer({ onStatus }: Props) {
  const { settings, bgSrc } = useAppSettings();

  useEffect(() => {
    onStatus("loading");
  }, [bgSrc, onStatus]);

  if (!settings.backgroundEnabled) return null;

  const px = blurPx(settings.blur);
  return (
    <div className="bg-stage" aria-hidden="true">
      {/* 模糊会把边缘一圈拉虚，放大一点让虚边挪到视口外 */}
      <img
        className="bg-img"
        src={bgSrc}
        alt=""
        style={px ? { filter: `blur(${px}px)`, transform: "scale(1.08)" } : undefined}
        onLoad={() => onStatus("ok")}
        onError={() => onStatus("error")}
      />
    </div>
  );
}
