"use client";

import { useRef, useState } from "react";
import { ImagePlus, RefreshCw, RotateCcw, Wallpaper, X } from "lucide-react";
import Dialog from "./Dialog";
import Switch from "./Switch";
import Tile from "./Tile";
import {
  BG_SOURCE_LABELS,
  BLUR_LEVELS,
  RANDOM_BG_API,
  UI_SCALE,
  useAppSettings,
  type AppSettings,
  type BgSource,
} from "@/lib/settings";
import { ACCENT_PRESETS } from "@/lib/theme";
import type { SaveStatus } from "@/lib/storage";

interface Props {
  open: boolean;
  onClose: () => void;
  onNotify: (message: string) => void;
}

const STATUS_TEXT = {
  loading: "正在获取背景…",
  ok: "背景图已更新",
  error: "无法获取背景，检查网络",
} as const;

const SOURCES: BgSource[] = ["random", "custom"];
/** 背景图整屏铺开，1920 长边足够，再大只是白占本机存储 */
const MAX_EDGE = 1920;

/** 本地图片压成 data URL：长边不超过 MAX_EDGE，统一转 JPEG */
async function shrinkToDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取失败"));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片解码失败"));
    img.src = raw;
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持图片压缩");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

/** 外观设置：强调色全局共用一套，背景则是一套开关/来源/虚化，改动即时生效并落到本机存储 */
export default function SettingsDialog({ open, onClose, onNotify }: Props) {
  const { settings, patch, bgStatus, shuffle } = useAppSettings();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);

  const write = async (next: Partial<AppSettings>) => {
    const status: SaveStatus = await patch(next);
    if (status === "failed") onNotify("外观设置没能写进本机存储");
    return status;
  };

  const pickFile = () => inputRef.current?.click();

  const setSource = (next: BgSource) => {
    // 还没选过图就直接开文件选择器，不让用户点了「本地图片」却什么都没发生
    if (next === "custom" && !settings.image) {
      pickFile();
      return;
    }
    if (next !== settings.source) void write({ source: next });
  };

  const pickImage = async (file?: File) => {
    if (!file) return;
    setPicking(true);
    try {
      if (!file.type.startsWith("image/")) throw new Error("只能选择图片文件");
      const dataUrl = await shrinkToDataUrl(file);
      const status = await write({ image: dataUrl, source: "custom" });
      if (status === "failed") {
        await write({ image: "" });
        onNotify("本机存储已满");
      } else {
        onNotify("背景已换成本地图");
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "图片读取失败");
    } finally {
      setPicking(false);
    }
  };

  const clearImage = async () => {
    const status = await write({ image: "", source: "random" });
    if (status !== "failed") onNotify("已清除本地图，背景退回随机动漫图");
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title="外观设置"
      subtitle="主题强调色、界面缩放与全局背景"
      footer={
        <button className="btn btn-filled" onClick={onClose}>
          完成
        </button>
      }
    >
      <div className="t-label" style={{ opacity: 0.7, marginBottom: 10 }}>
        主题强调色
      </div>
      <div
        className="flex gap-2"
        style={{ flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}
      >
        {ACCENT_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={`accent-dot ${settings.accent === preset.value ? "accent-dot-on" : ""}`}
            style={{ background: preset.value }}
            title={preset.name}
            aria-label={preset.name}
            onClick={() => void write({ accent: preset.value })}
          />
        ))}
        <label className="accent-custom">
          <input
            type="color"
            value={settings.accent}
            aria-label="自定义强调色"
            title="自定义强调色"
            onChange={(e) => void write({ accent: e.target.value })}
          />
        </label>
        <span className="muted" style={{ marginLeft: 4 }}>
          {settings.accent.toUpperCase()}
        </span>
      </div>

      <div className="divider" />

      <div className="t-label" style={{ opacity: 0.7, marginBottom: 10 }}>
        界面缩放
      </div>
      <div className="flex items-center gap-2" style={{ marginBottom: 14 }}>
        <span className="muted" style={{ flex: "none" }}>
          {UI_SCALE.min}%
        </span>
        <input
          className="zoom-slider"
          type="range"
          min={UI_SCALE.min}
          max={UI_SCALE.max}
          step={UI_SCALE.step}
          value={settings.uiScale}
          aria-label="界面缩放比例"
          onChange={(e) => void write({ uiScale: Number(e.target.value) })}
        />
        <span className="muted" style={{ flex: "none" }}>
          {UI_SCALE.max}%
        </span>
        <span className="zoom-value">{settings.uiScale}%</span>
        {settings.uiScale !== UI_SCALE.default && (
          <button
            type="button"
            className="btn btn-text"
            onClick={() => void write({ uiScale: UI_SCALE.default })}
          >
            <RotateCcw size={18} aria-hidden="true" />
            恢复 100%
          </button>
        )}
      </div>

      <div className="divider" />

      <Switch
        checked={settings.backgroundEnabled}
        label="背景图"
        hint={
          settings.backgroundEnabled
            ? "所有页面都铺一张背景图"
            : "关闭后所有页面用纯色底"
        }
        icon={Wallpaper}
        onChange={(checked) => void write({ backgroundEnabled: checked })}
      />

      {settings.backgroundEnabled && (
        <>
          <div className="divider" />
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 10 }}>
            背景来源
          </div>
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            {SOURCES.map((value) => (
              <button
                key={value}
                className={`chip ${settings.source === value ? "chip-selected" : ""}`}
                onClick={() => setSource(value)}
              >
                {BG_SOURCE_LABELS[value]}
              </button>
            ))}
          </div>

          {settings.source === "random" ? (
            <div className="flex items-center gap-3" style={{ marginTop: 14 }}>
              <Tile icon={RefreshCw} label="换一张" tone="tonal" onClick={shuffle} />
              <div
                className="muted"
                style={{
                  flex: 1,
                  padding: "10px 14px",
                  borderRadius: "var(--shape-m)",
                  background:
                    bgStatus === "error"
                      ? "var(--md-error-container)"
                      : "var(--md-surface-container)",
                  color: bgStatus === "error" ? "var(--md-on-error-container)" : undefined,
                  fontWeight: bgStatus === "error" ? 650 : 400,
                }}
              >
                {STATUS_TEXT[bgStatus]} · 图片来源 {RANDOM_BG_API}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3" style={{ marginTop: 14 }}>
              <Tile
                icon={ImagePlus}
                label={picking ? "处理中…" : settings.image ? "更换图片" : "选择图片"}
                tone="tonal"
                disabled={picking}
                onClick={pickFile}
              />
              <Tile icon={X} label="清除" tone="neutral" onClick={() => void clearImage()} />
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void pickImage(file);
            }}
          />

          <div className="divider" />
          <div className="t-label" style={{ opacity: 0.7, margin: "0 0 8px" }}>
            背景虚化
          </div>
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            {BLUR_LEVELS.map((level, i) => (
              <button
                key={level.label}
                className={`chip ${settings.blur === i ? "chip-selected" : ""}`}
                onClick={() => void write({ blur: i })}
              >
                {level.label}
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
