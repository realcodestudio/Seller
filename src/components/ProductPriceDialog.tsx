"use client";

import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import { priceLabel, yuan } from "@/lib/storage";
import type { Product } from "@/lib/types";

interface Props {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  /** 永久改价：写回货架上的商品价格 */
  onApply: (product: Product, price: number) => void;
  /** 单次改价：只往购物车塞一行特殊价 */
  onAddOnce: (product: Product, price: number) => void;
  /** 改价说明：带着来源标注并进这一单的备注 */
  onNote: (line: string) => void;
}

const PRESETS = [9.8, 9, 8.5, 8, 7.5, 7];

export default function ProductPriceDialog({
  open,
  product,
  onClose,
  onApply,
  onAddOnce,
  onNote,
}: Props) {
  const [mode, setMode] = useState<"rate" | "fixed">("rate");
  const [scope, setScope] = useState<"permanent" | "once">("permanent");
  const [rate, setRate] = useState("9");
  const [fixed, setFixed] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open || !product) return;
    setMode("rate");
    setScope("permanent");
    setRate("9");
    setFixed(String(product.price));
    setNote("");
  }, [open, product]);

  if (!product) return null;

  const base = product.basePrice ?? product.price;
  const rateNum = Number(rate);
  const fixedNum = Number(fixed);
  const next =
    mode === "rate"
      ? Math.round(base * (rateNum / 10) * 100) / 100
      : Math.round(fixedNum * 100) / 100;

  // 直接定价允许 0（送），折扣没有 0 折的意义
  const valid =
    mode === "rate" ? rateNum > 0 && rateNum < 10 : fixedNum >= 0 && fixedNum < base;
  const canRestore = product.basePrice !== undefined && product.price !== product.basePrice;

  const submit = () => {
    if (!valid) return;
    const text = note.trim();
    if (text) onNote(`${product.name}${scope === "once" ? "单次价" : "永久改价"}理由：${text}`);
    if (scope === "once") onAddOnce(product, next);
    else onApply({ ...product, basePrice: base }, next);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={480}
      title="编辑价格"
      subtitle={`${product.name} · 现价 ${priceLabel(product.price)}`}
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-filled" disabled={!valid} onClick={submit}>
            {scope === "once"
              ? `以 ${priceLabel(valid ? next : 0)} 加入购物车`
              : `应用新价 ${priceLabel(valid ? next : product.price)}`}
          </button>
        </>
      }
    >
      <div className="t-label" style={{ opacity: 0.7, marginBottom: 8 }}>
        生效范围
      </div>
      <div className="flex gap-2">
        <button
          className={`chip ${scope === "permanent" ? "chip-selected" : ""}`}
          onClick={() => setScope("permanent")}
        >
          永久改价
        </button>
        <button
          className={`chip ${scope === "once" ? "chip-selected" : ""}`}
          onClick={() => setScope("once")}
        >
          仅此单
        </button>
      </div>
      <div className="muted" style={{ marginTop: 8 }}>
        {scope === "permanent"
          ? "修改货架价格，之后每笔按新价计算"
          : "货架价格不变，这一件按特殊价加入购物车"}
      </div>

      <div className="t-label" style={{ opacity: 0.7, margin: "18px 0 8px" }}>
        计价方式
      </div>
      <div className="flex gap-2">
        <button
          className={`chip ${mode === "rate" ? "chip-selected" : ""}`}
          onClick={() => setMode("rate")}
        >
          按折扣
        </button>
        <button
          className={`chip ${mode === "fixed" ? "chip-selected" : ""}`}
          onClick={() => setMode("fixed")}
        >
          直接定价
        </button>
      </div>

      {mode === "rate" ? (
        <>
          <div className="flex gap-2" style={{ marginTop: 14, flexWrap: "wrap" }}>
            {PRESETS.map((p) => (
              <button
                key={p}
                className={`chip ${rate === String(p) ? "chip-selected" : ""}`}
                onClick={() => setRate(String(p))}
              >
                {p} 折
              </button>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
              自定义折扣（1–9.9 折）
            </div>
            <input
              className="field"
              type="number"
              inputMode="decimal"
              min={0.1}
              max={9.9}
              step={0.1}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </div>
        </>
      ) : (
        <div style={{ marginTop: 14 }}>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            价格（低于 {yuan(base)}）
          </div>
          <input
            className="field"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.5"
            value={fixed}
            onChange={(e) => setFixed(e.target.value)}
          />
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          备注（可选）
        </div>
        <input
          className="field"
          placeholder="例如：老客价、临期、样品"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div
        className="flex items-center justify-between"
        style={{
          marginTop: 20,
          padding: "14px 18px",
          borderRadius: "var(--shape-l)",
          background:
            scope === "once"
              ? "var(--md-secondary-container)"
              : "var(--md-primary-container)",
          color:
            scope === "once"
              ? "var(--md-on-secondary-container)"
              : "var(--md-on-primary-container)",
        }}
      >
        <div>
          <div className="t-label" style={{ opacity: 0.7 }}>
            {scope === "once" ? "这一件的结算价" : "调整后售价"}
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2 }}>
            {priceLabel(valid ? next : product.price)}
          </div>
        </div>
        <div className="muted" style={{ textAlign: "right" }}>
          {valid && next < base ? `省 ${yuan(base - next)}` : "输入有效价格"}
        </div>
      </div>

      {canRestore && scope === "permanent" && (
        <button
          className="btn"
          style={{ marginTop: 14 }}
          onClick={() => onApply({ ...product, basePrice: undefined }, base)}
        >
          恢复原价 {yuan(base)}
        </button>
      )}
    </Dialog>
  );
}
