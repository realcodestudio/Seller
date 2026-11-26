"use client";

import type { Ref } from "react";

interface Props {
  /** 挂 useOpenTransition 的返回，让加载屏跟着开灯 */
  ref?: Ref<HTMLDivElement>;
  label?: string;
}

/** 进活动时要等本机数据（或路由代码）就绪：整屏纯色，中间一个旋转圈 */
export default function LoadingScreen({ ref, label = "正在读取本机数据" }: Props) {
  return (
    <div
      ref={ref}
      className="loading-screen min-h-screen grid place-items-center"
      role="status"
      aria-label={label}
    >
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}
