"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** MD 的父级到子级（开灯放大）：目标页从被点那张卡片的位置淡入并放大到整屏 */
const FROM_SCALE = 0.9;
const FROM_MS = 300;
/** 加载屏换成内容时只补一段淡入，不再放大，免得连着两次缩放 */
const IN_MS = 200;
/** emphasized decelerate */
const FROM_EASE = "cubic-bezier(0.05, 0.7, 0.1, 1)";
/** 路由迟迟没换（开发环境首次编译这条路由）就别把原点留给下一次跳转 */
const HANDOFF_MS = 1500;
/** 点完活动后转圈屏至少停这么久再放内容进来，数据读得再快也走完这一段 */
export const OPEN_HOLD_MS = 500;

type Origin = { x: number; y: number; at: number };

let handoff: Origin | null = null;
/** 最近一次点卡片的时间。handoff 会被开灯动画取走，这一段得留着给加载屏计时 */
let openedAt = 0;

/** 点卡片时记下卡片中心在视口里的位置，目标页挂上时按它定缩放原点 */
export function markOpenOrigin(card: HTMLElement): void {
  const rect = card.getBoundingClientRect();
  openedAt = Date.now();
  handoff =
    rect.width && rect.height
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, at: openedAt }
      : null;
}

function lightOn(el: HTMLElement, origin: Origin | null): void {
  if (origin) {
    const rect = el.getBoundingClientRect();
    const within = (value: number, max: number) => Math.min(Math.max(value, 0), max);
    el.style.transformOrigin = `${within(origin.x - rect.left, rect.width)}px ${within(
      origin.y - rect.top,
      rect.height,
    )}px`;
  }
  el.style.willChange = "transform, opacity";
  const done = () => {
    el.style.willChange = "";
    el.style.transformOrigin = "";
  };
  // fill 取 backwards：起始帧就按 from 关键帧画，跑完特效整个交还给样式表
  el.animate(
    origin
      ? [{ opacity: 0, transform: `scale(${FROM_SCALE})` }, { opacity: 1, transform: "none" }]
      : [{ opacity: 0 }, { opacity: 1 }],
    { duration: origin ? FROM_MS : IN_MS, easing: FROM_EASE, fill: "backwards" },
  ).finished.then(done, done);
}

/**
 * 挂到目标页根元素上的 callback ref：数据没读出来时先上加载屏，根元素要晚一次才接上，
 * 所以不能靠挂载那一次的 effect。开灯放大地进场一次，之后同一页再换根节点（加载屏→内容）
 * 补一段淡入，不会瞬间蹦出整页。
 */
export function useOpenTransition<T extends HTMLElement>() {
  const opened = useRef(false);
  return useCallback((el: T | null) => {
    if (!el) return;
    const origin = handoff && Date.now() - handoff.at <= HANDOFF_MS ? handoff : null;
    handoff = null;
    // 路由加载慢到原点都过期了，也还是要淡入，不许瞬间蹦出一屏
    if (!origin && !isOpening() && !opened.current) return;
    opened.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    lightOn(el, origin);
  }, []);
}

/** 这次挂载是不是刚点活动开出来的 */
function isOpening(): boolean {
  return openedAt !== 0 && Date.now() - openedAt <= OPEN_HOLD_MS;
}

/**
 * 把内容举在转圈屏后面一段时间：数据在本机，读起来几乎是瞬时的，
 * 不等这一段就看不出「进场 → 加载 → 进入」三步。
 */
export function useOpeningHold(): boolean {
  const [held, setHeld] = useState(isOpening);

  useEffect(() => {
    if (!held) return;
    const left = OPEN_HOLD_MS - (Date.now() - openedAt);
    if (left <= 0) {
      setHeld(false);
      return;
    }
    const timer = setTimeout(() => setHeld(false), left);
    return () => clearTimeout(timer);
  }, [held]);

  return held;
}
