"use client";

import type { LucideIcon } from "lucide-react";

interface Props {
  checked: boolean;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  onChange: (value: boolean) => void;
}

export default function Switch({ checked, label, hint, icon: Icon, onChange }: Props) {
  return (
    <div
      className="flex items-center gap-4"
      style={{
        padding: "14px 16px",
        borderRadius: "var(--shape-l)",
        background: "var(--md-surface-container)",
      }}
    >
      {Icon && (
        <span
          className="icon-btn"
          style={{ pointerEvents: "none", background: "transparent" }}
        >
          <Icon size={26} strokeWidth={2.2} color="var(--md-primary)" />
        </span>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{label}</div>
        {hint && <div className="muted">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch ${checked ? "switch-on" : ""}`}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}
