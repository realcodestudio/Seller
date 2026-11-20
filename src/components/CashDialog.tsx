"use client";

import { useEffect, useState } from "react";
import { Check, Minus } from "lucide-react";
import Dialog from "./Dialog";
import Tile from "./Tile";
import { yuan } from "@/lib/storage";

interface Props {
  open: boolean;
  /** 本单应收 */
  total: number;
  onClose: () => void;
  /** 确认收款：把实交纸币金额与找零记进这一笔 */
  onConfirm: (given: number) => void;
  /** 忽略找钱：正常记账，不写收款与找零 */
  onSkip: () => void;
}

const BILLS = [100, 50, 20, 10, 5, 1];
/** 找零从大到小凑，角位收到分 */
const CHANGE_UNITS = [100, 50, 20, 10, 5, 1, 0.5, 0.1];

const cents = (amount: number) => Math.round(amount * 100);
const textToCents = (text: string) => {
  const value = Number(text.replace(/[^\d.]/g, ""));
  return Number.isFinite(value) ? cents(value) : 0;
};

/** 找零的面额组合，例如 92 → 50元×1 · 20元×2 · 1元×2 */
function breakdown(changeCents: number): string {
  let left = changeCents;
  const parts: string[] = [];
  for (const unit of CHANGE_UNITS) {
    const value = cents(unit);
    if (value > left || value === 0) continue;
    const count = Math.floor(left / value);
    left -= count * value;
    if (count > 0) parts.push(`${unit < 1 ? `${cents(unit) / 10}角` : `${unit}元`}×${count}`);
  }
  return parts.join(" · ");
}

export default function CashDialog({ open, total, onClose, onConfirm, onSkip }: Props) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setText("");
  }, [open, total]);

  const dueCents = cents(total);
  const givenCents = textToCents(text);
  const changeCents = givenCents - dueCents;
  /** 整单免费时不收钱也得能确认，否则结账卡在收款框里 */
  const free = dueCents === 0;
  const enough = free || (givenCents > 0 && changeCents >= 0);

  const addBill = (bill: number) =>
    setText(yuan((textToCents(text) + cents(bill)) / 100).slice(1));

  const confirm = () => {
    if (!enough) return;
    onConfirm(givenCents / 100);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title="现金收款"
      subtitle={`本单应收 ${yuan(total)}，点面额或输入实收`}
      footer={
        <>
          <Tile icon={Minus} label="不记现金" tone="neutral" onClick={onSkip} />
          <Tile
            icon={Check}
            label="确认收款"
            tone="primary"
            disabled={!enough}
            onClick={confirm}
          />
        </>
      }
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 10,
        }}
      >
        {BILLS.map((bill) => (
          <button
            key={bill}
            type="button"
            className="chip"
            style={{ fontSize: 18, fontWeight: 750 }}
            onClick={() => addBill(bill)}
          >
            {bill}元
          </button>
        ))}
        <button
          type="button"
          className="chip"
          style={{ fontSize: 16, fontWeight: 750 }}
          onClick={() => setText(yuan(total).slice(1))}
        >
          刚好
        </button>
        <button
          type="button"
          className="chip"
          style={{ fontSize: 16, fontWeight: 750 }}
          onClick={() => setText("")}
        >
          清零
        </button>
      </div>

      <div className="flex items-center gap-3" style={{ marginTop: 16 }}>
        <span className="muted t-label" style={{ flex: "none" }}>
          实收
        </span>
        <input
          className="field"
          style={{ flex: 1, fontSize: 24, fontWeight: 800 }}
          placeholder="0.00"
          inputMode="decimal"
          aria-label="实收金额"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              confirm();
            }
          }}
        />
      </div>

      <div
        style={{
          marginTop: 16,
          padding: "18px 20px",
          borderRadius: "var(--shape-xl)",
          background: enough
            ? "var(--md-success-container)"
            : "var(--md-surface-container-highest)",
          color: enough ? "var(--md-success)" : "var(--md-on-surface-variant)",
        }}
      >
        <div className="t-label">
          {free
            ? "本单免费"
            : givenCents === 0
              ? "还没输入收款金额"
              : changeCents === 0
                ? "刚好收齐"
                : changeCents > 0
                  ? "找零"
                  : "还差"}
        </div>
        <div
          style={{
            fontSize: 46,
            lineHeight: 1.1,
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {free ? yuan(0) : givenCents === 0 ? "—" : yuan(Math.abs(changeCents) / 100)}
        </div>
        {enough && changeCents > 0 && (
          <div style={{ marginTop: 6, fontSize: 15, fontWeight: 650 }}>
            {breakdown(changeCents)}
          </div>
        )}
      </div>
    </Dialog>
  );
}
