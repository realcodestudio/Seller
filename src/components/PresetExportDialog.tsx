"use client";

import { FileJson } from "lucide-react";
import Dialog from "./Dialog";
import Tile from "./Tile";
import { presetCounts } from "@/lib/export-preset";
import { yuan } from "@/lib/storage";
import type { Activity, CartLine, SaleRecord } from "@/lib/types";

interface Props {
  open: boolean;
  activity: Activity | null;
  records: SaleRecord[];
  cart: CartLine[];
  onClose: () => void;
  onExport: () => void;
}

const FACT_TONES = [
  ["var(--md-primary-container)", "var(--md-on-primary-container)"],
  ["var(--md-tertiary-container)", "var(--md-on-tertiary-container)"],
  ["var(--md-secondary-container)", "var(--md-on-secondary-container)"],
  ["var(--md-surface-container-high)", "var(--md-on-surface-variant)"],
] as const;

/** 导出活动预设：先说清文件里有什么，再落盘 */
export default function PresetExportDialog({
  open,
  activity,
  records,
  cart,
  onClose,
  onExport,
}: Props) {
  if (!activity) return null;
  const counts = presetCounts(activity, records, cart);
  const facts = [
    { label: "商品", value: `${counts.products} 件` },
    { label: "商品图", value: `${counts.images} 张` },
    { label: "分类", value: counts.categories ? `${counts.categories} 个` : "未分类" },
    {
      label: "进货件数",
      value: counts.stocked ? `${counts.stocked} 件已录` : "全部不计库存",
    },
    { label: "售出记录", value: `${counts.records} 笔 · ${yuan(counts.revenue)}` },
    {
      label: "整单优惠",
      value: counts.discs ? `${counts.discs} 笔 · 减 ${yuan(counts.knocked)}` : "没有优惠",
    },
    { label: "购物车", value: `${counts.cartPieces} 件` },
    { label: "头图 / 宣传图", value: `${counts.covers} 张 / ${counts.promos} 张` },
    {
      label: "订单核对",
      value: `已核 ${counts.audited} · 单号 ${counts.payNos} · 备注 ${counts.noted}`,
    },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title="导出活动预设"
      subtitle={`${activity.name} · ${activity.date}`}
      footer={
        <button className="btn btn-text" onClick={onClose}>
          取消
        </button>
      }
    >
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        {facts.map((fact, i) => (
          <div
            key={fact.label}
            style={{
              padding: "12px 16px",
              borderRadius: "var(--shape-l)",
              background: FACT_TONES[i % FACT_TONES.length][0],
              color: FACT_TONES[i % FACT_TONES.length][1],
            }}
          >
            <div className="t-label" style={{ opacity: 0.72 }}>
              {fact.label}
            </div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 2 }}>{fact.value}</div>
          </div>
        ))}
      </div>

      <Tile
        icon={FileJson}
        label="导出 JSON 单文件"
        hint="含全部图片"
        tone="primary"
        iconSize={30}
        style={{ minHeight: 108, marginTop: 20, width: "100%" }}
        onClick={onExport}
      />
    </Dialog>
  );
}
