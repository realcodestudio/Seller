"use client";

import { Archive, FileJson } from "lucide-react";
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
  onPick: (kind: "json" | "zip") => void;
}

const FACT_TONES = [
  ["var(--md-primary-container)", "var(--md-on-primary-container)"],
  ["var(--md-tertiary-container)", "var(--md-on-tertiary-container)"],
  ["var(--md-secondary-container)", "var(--md-on-secondary-container)"],
  ["var(--md-surface-container-high)", "var(--md-on-surface-variant)"],
] as const;

/** 导出活动预设：先说清包里有什么，再选格式 */
export default function PresetExportDialog({
  open,
  activity,
  records,
  cart,
  onClose,
  onPick,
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

      <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 20 }}>
        <Tile
          icon={FileJson}
          label="JSON 单文件"
          hint="图片内嵌，一份存全部"
          tone="primary"
          iconSize={30}
          style={{ minHeight: 108 }}
          onClick={() => onPick("json")}
        />
        <Tile
          icon={Archive}
          label="ZIP 预设包"
          hint="图片独立存放 + Excel 报表"
          tone="tonal"
          iconSize={30}
          style={{ minHeight: 108 }}
          onClick={() => onPick("zip")}
        />
      </div>

      <div className="muted" style={{ marginTop: 14 }}>
        两种格式都带全部字段：商品与价格、条码、分类、进货件数、商品图、活动头图、顾客屏宣传图，
        售出记录里的订单号、支付单号、备注、审计状态、现金找零、整单优惠，以及购物车。
        JSON 可读回；ZIP 里的图片是普通 jpg/png 文件，可以直接翻看。
      </div>
    </Dialog>
  );
}
