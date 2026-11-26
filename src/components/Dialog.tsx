"use client";

import { useEffect, useRef } from "react";

interface Props {
  open: boolean;
  title: string;
  subtitle?: string;
  width?: number;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** 弹窗可嵌套（如选图裁剪叠在活动设置上），Esc 只关最上面那层 */
const openDialogs = new Map<symbol, HTMLElement>();

const depth = (node: HTMLElement) => {
  let d = 0;
  for (let p = node.parentElement; p; p = p.parentElement) d += 1;
  return d;
};

/** 最上层 = DOM 里最深的那个；一样深就取文档里靠后的那个 */
function isTopmost(node: HTMLElement) {
  for (const other of openDialogs.values()) {
    if (other === node) continue;
    const gap = depth(node) - depth(other);
    if (gap < 0) return false;
    if (gap === 0 && (node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) > 0) {
      return false;
    }
  }
  return true;
}

export default function Dialog({
  open,
  title,
  subtitle,
  width = 560,
  onClose,
  footer,
  children,
}: Props) {
  const token = useRef(Symbol());
  const panel = useRef<HTMLDivElement | null>(null);
  /** 这一下按下是不是落在遮罩上：只在起落都在遮罩时才关，拖字选中拖出窗外不该把弹窗带走 */
  const downOnMask = useRef(false);
  useEffect(() => {
    if (!open) return;
    const node = panel.current;
    if (!node) return;
    openDialogs.set(token.current, node);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isTopmost(node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openDialogs.delete(token.current);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center p-6"
      style={{ background: "color-mix(in srgb, #1d1b20 45%, transparent)" }}
      onPointerDown={(e) => {
        downOnMask.current = e.target === e.currentTarget;
      }}
      onPointerUp={(e) => {
        const dismiss = downOnMask.current && e.target === e.currentTarget;
        downOnMask.current = false;
        if (dismiss) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        style={{
          width,
          maxWidth: "100%",
          maxHeight: "calc(88vh / var(--ui-zoom))",
          display: "flex",
          flexDirection: "column",
          background: "var(--md-surface-container-high)",
          borderRadius: "var(--shape-xxl)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.32)",
          animation: "dialog-in 220ms var(--ease-spring)",
        }}
      >
        <div style={{ padding: "24px 28px 8px" }}>
          <div className="t-display">{title}</div>
          {subtitle && <div className="t-body" style={{ marginTop: 4 }}>{subtitle}</div>}
        </div>
        <div style={{ padding: "8px 28px 16px", overflow: "auto" }}>{children}</div>
        {footer && (
          <div
            className="flex justify-end gap-2"
            style={{ padding: "12px 28px 24px" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
