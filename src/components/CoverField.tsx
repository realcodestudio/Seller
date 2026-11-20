"use client";

import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import ImageCropperDialog, { BANNER } from "./ImageCropperDialog";
import Tile from "./Tile";

interface Props {
  value: string;
  name?: string;
  onChange: (next: string) => void;
}

const MAX_BYTES = 12 * 1024 * 1024;

/** 本地选图 → 按 4:3 裁剪 → 写回活动的头图 data URL */
export default function CoverField({ value, name, onChange }: Props) {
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
      setError(`图片约 ${Math.round(file.size / 1024 / 1024)}MB，上限 12MB`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError("");
      setSrc(String(reader.result));
    };
    reader.onerror = () => setError("图片读取失败");
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <div className="flex items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={onFile}
        />
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt=""
            style={{
              width: 168,
              height: 126,
              objectFit: "cover",
              borderRadius: "var(--shape-s)",
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: 168,
              height: 126,
              borderRadius: "var(--shape-s)",
              border: "2px dashed var(--md-outline-variant)",
              display: "grid",
              placeItems: "center",
              color: "var(--md-on-surface-variant)",
              fontSize: 13,
            }}
          >
            不选图则自动生成
          </div>
        )}
        <div className="flex-1">
          <Tile
            icon={ImagePlus}
            label={value ? "更换头图" : "从本地选头图"}
            hint={value ? undefined : "不选则按活动名自动生成"}
            tone="tonal"
            onClick={() => inputRef.current?.click()}
          />
        </div>
        {value && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => onChange("")}
            aria-label="清除头图"
            title="清除头图"
          >
            <X size={24} />
          </button>
        )}
      </div>
      <div className="muted" style={{ marginTop: 8, fontSize: 13 }}>
        选完会进入裁剪，按 4:3 保存后铺满整张活动卡片；不设图会自动生成一张
      </div>
      {error && (
        <div
          role="status"
          style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: "var(--md-error)" }}
        >
          {error}
        </div>
      )}
      {src && (
        <ImageCropperDialog
          open
          src={src}
          name={name}
          ratio={BANNER}
          heading="裁剪活动头图"
          onClose={() => setSrc(null)}
          onDone={(dataUrl) => {
            setSrc(null);
            onChange(dataUrl);
          }}
        />
      )}
    </div>
  );
}
