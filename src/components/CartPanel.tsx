"use client";

import { useState } from "react";
import {
  BadgePercent,
  Banknote,
  Check,
  MessageCircle,
  Minus,
  Plus,
  ScanLine,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import MarqueeText from "./MarqueeText";
import Tile from "./Tile";
import type { CartLine, DiscountRule, PaymentMethod } from "@/lib/types";
import type { Pricing } from "@/lib/discount";
import { PAYMENT_LABELS } from "@/lib/types";
import { yuan } from "@/lib/storage";

interface Props {
  cart: CartLine[];
  payment: PaymentMethod;
  note: string;
  /** 弹窗里已经记下的带来源说明，只展示不编辑 */
  autoNote: string;
  onPaymentChange: (method: PaymentMethod) => void;
  onNoteChange: (value: string) => void;
  onQty: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onCheckout: () => void;
  /** 优惠后的价格：原价、减掉多少、应收 */
  pricing: Pricing;
  /** 当前选的优惠规则，没选就是 null */
  rule: DiscountRule | null;
  onDiscount: () => void;
}

const METHOD_ICONS: Record<PaymentMethod, LucideIcon> = {
  wechat: MessageCircle,
  alipay: ScanLine,
  cash: Banknote,
};

const METHODS: PaymentMethod[] = ["wechat", "alipay", "cash"];

export default function CartPanel({
  cart,
  payment,
  note,
  autoNote,
  onPaymentChange,
  onNoteChange,
  onQty,
  onRemove,
  onClear,
  onCheckout,
  pricing,
  rule,
  onDiscount,
}: Props) {
  const count = cart.reduce((sum, l) => sum + l.qty, 0);
  /**
   * 二次确认：第一下只把按钮换成「确认」，第二下才记账。
   * 记的是这一单的件数和应收，车上或优惠一变就对不上，自动退回「结账」。
   */
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const order = `${count}·${pricing.due}`;
  const armed = confirmFor === order;

  const tapCheckout = () => {
    if (!armed) {
      setConfirmFor(order);
      return;
    }
    setConfirmFor(null);
    onCheckout();
  };

  return (
    <section className="card" data-cart-target="">
      <div className="card-head">
        <div className="t-display">购物车</div>
        {cart.length > 0 && (
          <Tile icon={X} label="清空" tone="neutral" onClick={onClear} />
        )}
      </div>

      <div className="card-body">
        {cart.length === 0 ? (
          <div
            style={{
              padding: "48px 20px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              borderRadius: "var(--shape-l)",
              background: "var(--md-surface-container)",
              marginTop: 4,
              color: "var(--md-on-surface-variant)",
            }}
          >
            <ShoppingCart size={44} strokeWidth={1.6} />
            <div style={{ marginTop: 10, fontWeight: 650 }}>购物车是空的</div>
            <div className="muted">从左侧选择商品开始售货</div>
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {cart.map((line) => (
              <li
                key={line.productId}
                className="row"
                style={{ padding: "8px 8px 10px", marginBottom: 4 }}
              >
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="thumb"
                    src={line.image}
                    alt={line.name}
                    width={56}
                    height={56}
                  />
                  <div className="flex-1 min-w-0">
                    <MarqueeText className="cart-line-name">{line.name}</MarqueeText>
                    <MarqueeText className="muted">
                      {yuan(line.price)} / 件
                      {line.once && line.listPrice !== undefined && (
                        <span
                          style={{
                            marginLeft: 6,
                            textDecoration: "line-through",
                            opacity: 0.7,
                          }}
                        >
                          {yuan(line.listPrice)}
                        </span>
                      )}
                      {line.once && (
                        <span
                          className="badge badge-soft"
                          style={{
                            marginLeft: 6,
                            height: 20,
                            fontSize: 11,
                            background: "var(--md-tertiary-container)",
                            color: "var(--md-on-tertiary-container)",
                          }}
                        >
                          单次价
                        </span>
                      )}
                    </MarqueeText>
                  </div>
                  <div className="t-price cart-line-total">
                    {yuan(line.price * line.qty)}
                  </div>
                </div>

                <div
                  className="flex items-center gap-2"
                  style={{ marginTop: 8, paddingLeft: 64 }}
                >
                  <button
                    className="icon-btn"
                    onClick={() => onQty(line.productId, -1)}
                    aria-label="减少数量"
                  >
                    <Minus size={26} strokeWidth={2.4} />
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => onQty(line.productId, 1)}
                    aria-label="增加数量"
                  >
                    <Plus size={26} strokeWidth={2.4} />
                  </button>
                  <span
                    style={{
                      minWidth: 44,
                      textAlign: "center",
                      fontSize: 22,
                      fontWeight: 800,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {line.qty}
                  </span>
                  <span style={{ flex: 1 }} />
                  <button
                    className="icon-btn"
                    style={{ color: "var(--md-error)" }}
                    onClick={() => onRemove(line.productId)}
                    aria-label="移除该行"
                  >
                    <Trash2 size={24} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div style={{ flex: "none", padding: "8px 20px 20px" }}>
        <div className="divider" />

        <div className="t-label" style={{ margin: "12px 0 8px", opacity: 0.7 }}>
          付款方式
        </div>
        <div className="flex gap-3">
          {METHODS.map((m) => (
            <Tile
              key={m}
              icon={METHOD_ICONS[m]}
              label={PAYMENT_LABELS[m]}
              selected={payment === m}
              onClick={() => onPaymentChange(m)}
            />
          ))}
        </div>

        <div className="t-label" style={{ margin: "16px 0 8px", opacity: 0.7 }}>
          备注（可选）
        </div>
        <input
          className="field"
          inputMode="text"
          placeholder="本笔备注"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
        />
        {autoNote && (
          <div className="muted" style={{ marginTop: 8, lineHeight: 1.5 }}>
            {autoNote}
          </div>
        )}

        <div
          className="flex items-end justify-between"
          style={{ margin: "18px 0 14px" }}
        >
          <div style={{ minWidth: 0 }}>
            <div className="t-label" style={{ opacity: 0.7 }}>
              合计 {count} 件
            </div>
            {pricing.off > 0 && (
              <MarqueeText className="cart-was">
                原价 {yuan(pricing.base)} · {pricing.label} 减 {yuan(pricing.off)}
              </MarqueeText>
            )}
            <MarqueeText className="cart-total">{yuan(pricing.due)}</MarqueeText>
          </div>
        </div>

        <div className="checkout-row">
          <button
            className={`btn btn-checkout${armed ? " btn-checkout-on" : ""}`}
            disabled={cart.length === 0}
            onClick={tapCheckout}
          >
            <span className="flex items-center gap-3">
              {armed ? (
                <Check size={23} strokeWidth={2.6} />
              ) : (
                <Wallet size={23} strokeWidth={2.2} />
              )}
              {armed ? "确认" : "结账"}
            </span>
          </button>
          <button
            type="button"
            className={`btn btn-discount${rule ? " btn-discount-on" : ""}`}
            disabled={cart.length === 0}
            onClick={onDiscount}
            aria-label={
              rule
                ? `整单优惠 ${pricing.label}，已减 ${yuan(pricing.off)}`
                : "整单优惠，打折或抹零"
            }
          >
            <BadgePercent size={22} strokeWidth={2.2} />
            <span>{rule ? pricing.label : "优惠"}</span>
            {rule && pricing.off > 0 && (
              <span style={{ fontSize: 12 }}>−{yuan(pricing.off)}</span>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
