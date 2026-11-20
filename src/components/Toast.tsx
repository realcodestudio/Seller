"use client";

import { useEffect, useState } from "react";

export interface ToastState {
  text: string;
  tone?: "ok" | "warn";
}

export default function Toast({ toast }: { toast: ToastState | null }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const hide = window.setTimeout(() => setVisible(false), 1800);
    return () => window.clearTimeout(hide);
  }, [toast]);

  if (!toast) return null;

  return (
    <div
      className="toast-host pointer-events-none fixed left-1/2 top-6 z-50"
      style={{
        transform: `translate(-50%, ${visible ? "0" : "-24px"})`,
        opacity: visible ? 1 : 0,
        transition: "transform 180ms ease, opacity 180ms ease",
      }}
    >
      <div
        className="rounded-lg px-4 py-2 text-sm text-white shadow-lg"
        style={{ background: toast.tone === "ok" ? "#1f9d55" : "#d97706" }}
      >
        {toast.text}
      </div>
    </div>
  );
}
