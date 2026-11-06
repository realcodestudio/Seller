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
const stack: symbol[] = [];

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
  useEffect(() => {
    if (!open) return;
    stack.push(token.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && stack[stack.length - 1] === token.current) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = stack.indexOf(token.current);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center p-6"
      style={{ background: "color-mix(in srgb, #1d1b20 45%, transparent)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{
          width,
          maxWidth: "100%",
          maxHeight: "88vh",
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
