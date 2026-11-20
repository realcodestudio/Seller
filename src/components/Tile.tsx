"use client";

import type { LucideIcon } from "lucide-react";

interface Props {
  icon: LucideIcon;
  label: string;
  hint?: string;
  tone?: "tonal" | "tertiary" | "danger" | "neutral" | "primary";
  selected?: boolean;
  disabled?: boolean;
  iconSize?: number;
  /** 只留图标，文字挪到 aria-label/title（卡片操作位太窄时用） */
  iconOnly?: boolean;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  title?: string;
}

/** 触屏主控件：大图标在上、小字说明在下 */
export default function Tile({
  icon: Icon,
  label,
  hint,
  tone,
  selected,
  disabled,
  iconSize = 26,
  iconOnly,
  style,
  onClick,
  title,
}: Props) {
  const toneClass =
    tone === "primary"
      ? "tile-primary"
      : tone === "tonal"
        ? "tile-tonal"
        : tone === "tertiary"
          ? "tile-tertiary"
          : tone === "danger"
            ? "tile-danger"
            : tone === "neutral"
              ? "tile-neutral"
              : "";

  return (
    <button
      type="button"
      title={title ?? label}
      aria-label={iconOnly ? label : undefined}
      disabled={disabled}
      onClick={onClick}
      className={`tile ${toneClass} ${selected ? "tile-selected" : ""} ${iconOnly ? "tile-icon" : ""}`}
      style={style}
    >
      <Icon size={iconSize} strokeWidth={2.2} />
      {!iconOnly && <span className="tile-label">{label}</span>}
      {hint && <span className="tile-label" style={{ opacity: 0.65 }}>{hint}</span>}
    </button>
  );
}
