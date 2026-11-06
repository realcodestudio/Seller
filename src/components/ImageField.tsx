"use client";

import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import ImageCropperDialog from "./ImageCropperDialog";
import Tile from "./Tile";
import { productImage } from "@/lib/product-image";

interface Props {
  value: string;
  name?: string;
  onChange: (next: string) => void;
  compact?: boolean;
}

const MAX_BYTES = 12 * 1024 * 1024;

/** 本地选图 → 裁剪 1:1 → 写入 data URL */
export default function ImageField({ value, name, onChange, compact }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState("");

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("只能选择图片文件");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`图片约 ${Math.round(file.size / 1024 / 1024)}MB，请选 12MB 以内的`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError("");
      setSrc(String(reader.result));
    };
    reader.onerror = () => setError("图片读取失败，换一张试试");
    reader.readAsDataURL(file);
  };

  const hidden = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      style={{ display: "none" }}
      onChange={onFile}
    />
  );

  const cropper = src && (
    <ImageCropperDialog
      open
      src={src}
      name={name}
      onClose={() => setSrc(null)}
      onDone={(dataUrl) => {
        setSrc(null);
        onChange(dataUrl);
      }}
    />
  );

  const notice = error && (
    <div
      role="status"
      style={{
        marginTop: 6,
        fontSize: 13,
        fontWeight: 700,
        color: "var(--md-error)",
      }}
    >
      {error}
    </div>
  );

  const preview = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={productImage(name ?? "", value)}
      alt=""
      style={{
        width: compact ? 54 : 96,
        height: compact ? 54 : 96,
        objectFit: "cover",
        borderRadius: "var(--shape-s)",
        display: "block",
        backgroundColor: "var(--md-surface-container-highest)",
      }}
    />
  );

  if (compact) {
    return (
      <div>
        <div className="flex items-center gap-2">
          {hidden}
          <button
            type="button"
            className="icon-btn"
            style={{ width: 58, height: 58, padding: 2 }}
            onClick={() => inputRef.current?.click()}
            aria-label="选择图片"
            title="从本地选择图片"
          >
            {preview}
          </button>
          {value ? (
            <button
              type="button"
              className="icon-btn"
              onClick={() => onChange("")}
              aria-label="清除图片"
              title="清除图片，恢复自动生成"
            >
              <X size={22} />
            </button>
          ) : (
            <span className="muted" style={{ fontSize: 13 }}>
              自动生成
            </span>
          )}
        </div>
        {cropper}
        {notice}
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        {hidden}
        {preview}
        <div className="flex-1">
          <Tile
            icon={ImagePlus}
            label={value ? "更换图片" : "从本地选图"}
            hint={value ? undefined : "留空则自动生成配图"}
            tone="tonal"
            onClick={() => inputRef.current?.click()}
          />
        </div>
        {value ? (
          <button
            type="button"
            className="icon-btn"
            onClick={() => onChange("")}
            aria-label="清除图片"
            title="清除图片，恢复自动生成"
          >
            <X size={24} />
          </button>
        ) : null}
      </div>
      <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>
        选完图片后会进入裁剪，按货架图的 1:1 比例保存
      </div>
      {cropper}
      {notice}
    </div>
  );
}
