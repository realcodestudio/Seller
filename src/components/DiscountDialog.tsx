"use client";

import { useEffect, useState } from "react";
import { BadgePercent, Check, PenLine, Tag, Trash2, Wand2 } from "lucide-react";
import Dialog from "./Dialog";
import Tile from "./Tile";
import {
  RATE_PRESETS,
  dueOf,
  parsePrice,
  parseRate,
  priceCart,
  sameRule,
} from "@/lib/discount";
import { yuan } from "@/lib/storage";
import type { DiscountRule } from "@/lib/types";

interface Props {
  open: boolean;
  /** 优惠前合计 */
  base: number;
  rule: DiscountRule | null;
  onClose: () => void;
  /** 理由为空串时只换规则，不往备注里写 */
  onApply: (rule: DiscountRule | null, reason: string) => void;
}

const LABEL_YUAN: DiscountRule = { kind: "drop", to: "yuan" };
const LABEL_JIAO: DiscountRule = { kind: "drop", to: "jiao" };

const SECTION = { margin: "18px 0 10px", opacity: 0.7 } as const;
const AMOUNT = {
  textAlign: "right" as const,
  fontVariantNumeric: "tabular-nums",
  fontWeight: 800,
};

/** 整单优惠：先挑规则，弹窗里当场算给收银看，确认才落到这一单上 */
export default function DiscountDialog({ open, base, rule, onClose, onApply }: Props) {
  const [pick, setPick] = useState<DiscountRule | null>(rule);
  const [custom, setCustom] = useState(() =>
    rule?.kind === "rate" ? String(rule.rate) : "",
  );
  const [priceText, setPriceText] = useState(() =>
    rule?.kind === "price" ? String(rule.due) : "",
  );
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setPick(rule);
    setCustom(rule?.kind === "rate" ? String(rule.rate) : "");
    setPriceText(rule?.kind === "price" ? String(rule.due) : "");
    setReason("");
  }, [open, rule]);

  const pricing = priceCart(base, pick);

  const chooseRate = (rate: number) => {
    setCustom(String(rate));
    setPick({ kind: "rate", rate });
  };

  const typeRate = (text: string) => {
    setCustom(text);
    const rate = parseRate(text);
    setPick(rate === null ? null : { kind: "rate", rate });
  };

  const typePrice = (text: string) => {
    setPriceText(text);
    const due = parsePrice(text);
    setPick(due === null ? null : { kind: "price", due });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title="整单优惠"
      subtitle={`原价合计 ${yuan(base)}`}
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          <Tile
            icon={Trash2}
            label="不用优惠"
            tone="neutral"
            onClick={() => {
              onApply(null, "");
              onClose();
            }}
          />
          <Tile
            icon={Check}
            label="按这个收"
            tone="primary"
            disabled={!pick}
            onClick={() => {
              onApply(pick, reason.trim());
              onClose();
            }}
          />
        </>
      }
    >
      <div className="t-label" style={SECTION}>
        打折
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          gap: 10,
        }}
      >
        {RATE_PRESETS.map((rate) => {
          const item: DiscountRule = { kind: "rate", rate };
          const on = sameRule(pick, item);
          return (
            <button
              key={rate}
              type="button"
              className={`chip ${on ? "chip-selected" : ""}`}
              style={{ fontSize: 18, fontWeight: 750 }}
              aria-pressed={on}
              onClick={() => chooseRate(rate)}
            >
              {rate}折
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3" style={{ marginTop: 12 }}>
        <BadgePercent size={22} className="muted" style={{ flex: "none" }} />
        <input
          className="field"
          style={{ flex: 1, minWidth: 0, minHeight: 52, fontSize: 20, fontWeight: 750 }}
          placeholder="自定义折数，0.1～9.9"
          aria-label="自定义折数"
          inputMode="decimal"
          value={custom}
          onChange={(e) => typeRate(e.target.value)}
        />
        <span className="muted" style={{ flex: "none", fontSize: 13 }}>
          {custom && parseRate(custom) === null ? "折数不在范围内" : "折"}
        </span>
      </div>

      <div className="t-label" style={SECTION}>
        抹零
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {[
          { item: LABEL_YUAN, name: "抹到元", hint: "角和分不要", icon: Wand2 },
          { item: LABEL_JIAO, name: "抹到角", hint: "分不要", icon: Wand2 },
        ].map(({ item, name, hint, icon: Icon }) => {
          const on = sameRule(pick, item);
          return (
            <button
              key={name}
              type="button"
              className={`tile ${on ? "tile-selected" : "tile-neutral"}`}
              aria-pressed={on}
              onClick={() => setPick(on ? null : item)}
            >
              <Icon size={26} strokeWidth={2.2} />
              <span className="tile-label">{name}</span>
              <span className="tile-label" style={{ opacity: 0.65 }}>
                {hint} · 减 {yuan(base - dueOf(base, item))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="t-label" style={SECTION}>
        一口价
      </div>
      <div className="flex items-center gap-3">
        <Tag size={22} className="muted" style={{ flex: "none" }} />
        <input
          className="field"
          style={{ flex: 1, minWidth: 0, minHeight: 52, fontSize: 20, fontWeight: 750 }}
          placeholder={`直接输入应收，最高 ${yuan(base)}`}
          aria-label="应收金额"
          inputMode="decimal"
          value={priceText}
          onChange={(e) => typePrice(e.target.value)}
        />
        <span className="muted" style={{ flex: "none", fontSize: 13 }}>
          {priceText && parsePrice(priceText) === null ? "金额不对" : "元"}
        </span>
      </div>

      {pick && (
        <>
          <div className="t-label" style={SECTION}>
            优惠理由
          </div>
          <div className="flex items-center gap-3">
            <PenLine size={22} className="muted" style={{ flex: "none" }} />
            <input
              className="field"
              style={{ flex: 1, minWidth: 0, minHeight: 52, fontSize: 20, fontWeight: 750 }}
              placeholder="例如：老客价、批量、零头不要"
              aria-label="优惠理由"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <span className="muted" style={{ flex: "none", fontSize: 13 }}>
              写进备注
            </span>
          </div>
        </>
      )}

      <div
        style={{
          marginTop: 20,
          padding: "16px 20px",
          borderRadius: "var(--shape-xl)",
          background: pick
            ? "var(--md-tertiary-container)"
            : "var(--md-surface-container-highest)",
          color: pick ? "var(--md-on-tertiary-container)" : "var(--md-on-surface-variant)",
        }}
      >
        <div className="flex items-center justify-between" style={{ fontSize: 15 }}>
          <span>原价合计</span>
          <span style={AMOUNT}>{yuan(pricing.base)}</span>
        </div>
        <div
          className="flex items-center justify-between"
          style={{ fontSize: 15, marginTop: 6, opacity: pricing.off > 0 ? 1 : 0.55 }}
        >
          <span>{pick ? `${pricing.label} 减` : "优惠"}</span>
          <span style={AMOUNT}>−{yuan(pricing.off)}</span>
        </div>
        <div className="divider" style={{ margin: "12px 0" }} />
        <div className="flex items-end justify-between">
          <span className="t-label">本单应收</span>
          <span
            style={{
              ...AMOUNT,
              fontSize: 38,
              lineHeight: 1.05,
              color: "var(--md-primary)",
            }}
          >
            {yuan(pricing.due)}
          </span>
        </div>
      </div>

      {pick && pricing.off === 0 && (
        <div className="muted" style={{ marginTop: 10 }}>
          按这条规则一分没减。
        </div>
      )}
    </Dialog>
  );
}
