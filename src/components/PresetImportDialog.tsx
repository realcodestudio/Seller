"use client";

import { useRef, useState } from "react";
import { FileJson, FolderOpen, TriangleAlert } from "lucide-react";
import Dialog from "./Dialog";
import Tile from "./Tile";
import { presetCounts } from "@/lib/export-preset";
import { parsePreset, presetSizeLabel, type PresetData } from "@/lib/import-preset";
import { formatTime, yuan } from "@/lib/storage";
import type { Activity } from "@/lib/types";

interface Props {
  open: boolean;
  activities: Activity[];
  onClose: () => void;
  onImport: (preset: PresetData, mode: "overwrite" | "fresh") => void | Promise<void>;
}

/** 从导出的 JSON 预设还原一场活动：先读文件、看清内容，再决定覆盖还是另起一场 */
export default function PresetImportDialog({ open, activities, onClose, onImport }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preset, setPreset] = useState<PresetData | null>(null);
  const [error, setError] = useState("");

  const reset = () => {
    setPreset(null);
    setError("");
  };

  const close = () => {
    reset();
    onClose();
  };

  const pick = async (file?: File) => {
    if (!file) return;
    reset();
    try {
      const text = await file.text();
      setPreset(parsePreset(text, file.size));
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取文件失败");
    }
  };

  const clash = preset ? activities.find((a) => a.id === preset.activity.id) : undefined;
  const counts = preset ? presetCounts(preset.activity, preset.records, preset.cart) : null;

  return (
    <Dialog
      open={open}
      onClose={close}
      width={620}
      title="导入活动预设"
      subtitle={preset
        ? `已读取 ${presetSizeLabel(preset.bytes)} · ${preset.exportedAt ? formatTime(preset.exportedAt) : "未知导出时间"}`
        : "选择之前导出的 .json 预设文件"}
      footer={
        <>
          <button className="btn btn-text" onClick={close}>
            {preset || error ? "取消" : "关闭"}
          </button>
          {preset && counts && (
            <>
              {clash && (
                <button className="btn btn-text" onClick={() => onImport(preset, "fresh")}>
                  导成新一场
                </button>
              )}
              <button
                className="btn btn-filled"
                onClick={() => onImport(preset, clash ? "overwrite" : "fresh")}
              >
                {clash ? "覆盖已有活动" : "开始导入"}
              </button>
            </>
          )}
        </>
      }
    >
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        style={{ display: "none" }}
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && (
        <div
          role="alert"
          className="flex items-center gap-3"
          style={{
            padding: 16,
            borderRadius: "var(--shape-l)",
            background: "var(--md-error-container)",
            color: "var(--md-on-error-container)",
            fontWeight: 650,
          }}
        >
          <TriangleAlert size={26} />
          <span style={{ flex: 1 }}>{error}</span>
        </div>
      )}

      {!preset && !error && (
        <div style={{ display: "grid", placeItems: "center", padding: "18px 0 8px", gap: 12 }}>
          <FileJson size={54} strokeWidth={1.6} style={{ opacity: 0.5 }} />
          <div className="muted" style={{ textAlign: "center", maxWidth: 380 }}>
            ZIP 包的图片是单独文件，不能直接还原，要用 JSON 预设。
          </div>
          <Tile
            icon={FolderOpen}
            label="选择 JSON 文件"
            tone="primary"
            iconSize={28}
            onClick={() => input.current?.click()}
          />
        </div>
      )}

      {preset && counts && (
        <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div
            style={{
              gridColumn: "1 / -1",
              padding: "16px 18px",
              borderRadius: "var(--shape-l)",
              background: "var(--md-primary-container)",
              color: "var(--md-on-primary-container)",
            }}
          >
            <div className="t-label" style={{ opacity: 0.72 }}>
              活动
            </div>
            <div style={{ fontSize: 23, fontWeight: 800 }}>{preset.activity.name}</div>
            <div style={{ marginTop: 4 }}>
              {preset.activity.date} · {preset.activity.scannerEnabled ? "含扫码枪设置" : "扫码枪关闭"}
              {preset.activity.note ? ` · ${preset.activity.note}` : ""}
            </div>
          </div>

          {[
            { label: "商品", value: `${counts.products} 件（${counts.images} 张图）` },
            {
              label: "售出记录",
              value: `${counts.records} 笔 · ${counts.pieces} 件 · ${yuan(counts.revenue)}`,
            },
            { label: "购物车", value: `${counts.cartPieces} 件未结账` },
            {
              label: "价格设置",
              value: preset.activity.products.filter((p) => p.basePrice).length
                ? `${preset.activity.products.filter((p) => p.basePrice).length} 件已打折`
                : "全部原价",
            },
            {
              label: "分类",
              value: counts.categories ? `${counts.categories} 个分类` : "全部未分类",
            },
            {
              label: "进货件数",
              value: counts.stocked
                ? `${counts.stocked} 件货物计库存`
                : "全部不计库存",
            },
            {
              label: "活动图",
              value: `头图 ${counts.covers} 张 · 宣传图 ${counts.promos} 张`,
            },
            {
              label: "订单核对",
              value: `已核 ${counts.audited} 笔 · 支付单号 ${counts.payNos} 笔 · 备注 ${counts.noted} 笔`,
            },
            {
              label: "整单优惠",
              value: counts.discs
                ? `${counts.discs} 笔 · 减 ${yuan(counts.knocked)}`
                : "没有优惠",
            },
          ].map((fact) => (
            <div
              key={fact.label}
              style={{
                padding: "12px 16px",
                borderRadius: "var(--shape-l)",
                background: "var(--md-surface-container)",
              }}
            >
              <div className="t-label" style={{ opacity: 0.62 }}>
                {fact.label}
              </div>
              <div style={{ fontSize: 18, fontWeight: 750, marginTop: 2 }}>{fact.value}</div>
            </div>
          ))}

          {clash && (
            <div
              className="flex items-center gap-3"
              style={{
                gridColumn: "1 / -1",
                padding: 14,
                borderRadius: "var(--shape-l)",
                background: "var(--md-error-container)",
                color: "var(--md-on-error-container)",
                fontWeight: 650,
              }}
            >
              <TriangleAlert size={24} />
              <span>
                本机已有同名活动「{clash.name}」（{clash.products.length} 件商品）。覆盖会替换其商品与售出记录。
              </span>
            </div>
          )}

          {preset.patched > 0 && (
            <div className="muted" style={{ gridColumn: "1 / -1" }}>
              {preset.patched} 处字段缺失或非数字，已按默认值补齐，导入后核对价格。
            </div>
          )}

          {preset.bytes > 4 * 1024 * 1024 && (
            <div className="muted" style={{ gridColumn: "1 / -1" }}>
              文件 {presetSizeLabel(preset.bytes)}，图片内嵌，可能超出本机存储上限。
            </div>
          )}

          <div style={{ gridColumn: "1 / -1" }}>
            <button className="btn btn-text" onClick={() => input.current?.click()}>
              重新选择
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
