"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * 列表换序时让卡片从旧位置滑到新位置。
 * 量的是 offsetLeft/offsetTop（布局位置），不受正在跑的 transform 动画影响。
 */
export function useFlipOrder(host: RefObject<HTMLElement | null>): void {
  const previous = useRef(new Map<string, { x: number; y: number }>());

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-id]"));
    const current = new Map<string, { x: number; y: number }>();
    for (const node of nodes) {
      const id = node.dataset.flipId;
      if (id) current.set(id, { x: node.offsetLeft, y: node.offsetTop });
    }

    const before = previous.current;
    if (before.size > 0) {
      for (const node of nodes) {
        const id = node.dataset.flipId;
        if (!id) continue;
        const from = before.get(id);
        const to = current.get(id);
        if (!from || !to) continue;
        const dx = from.x - to.x;
        const dy = from.y - to.y;
        if (!dx && !dy) continue;
        node.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: "translate(0, 0)" },
          ],
          { duration: 300, easing: "cubic-bezier(0.2, 0, 0, 1)" },
        );
      }
    }
    previous.current = current;
  });
}
