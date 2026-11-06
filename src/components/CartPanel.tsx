"use client";

import {
  Banknote,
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
import Tile from "./Tile";
import type { CartLine, PaymentMethod } from "@/lib/types";
import { PAYMENT_LABELS } from "@/lib/types";
import { yuan } from "@/lib/storage";

interface Props {
  cart: CartLine[];
  payment: PaymentMethod;
  note: string;
  onPaymentChange: (method: PaymentMethod) => void;
  onNoteChange: (value: string) => void;
  onQty: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onCheckout: () => void;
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
  onPaymentChange,
  onNoteChange,
  onQty,
  onRemove,
  onClear,
  onCheckout,
}: Props) {
  const total = cart.reduce((sum, l) => sum + l.price * l.qty, 0);
  const count = cart.reduce((sum, l) => sum + l.qty, 0);

  return (
    <section className="card">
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
                    <div
                      className="truncate"
                      style={{ fontWeight: 650, fontSize: 15 }}
                    >
                      {line.name}
                    </div>
                    <div className="muted">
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
                    </div>
                  </div>
                  <div
                    className="t-price"
                    style={{ width: 84, textAlign: "right" }}
                  >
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
          placeholder="选填，记在这一笔上"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
        />

        <div
          className="flex items-end justify-between"
          style={{ margin: "18px 0 14px" }}
        >
          <div>
            <div className="t-label" style={{ opacity: 0.7 }}>
              合计 {count} 件
            </div>
            <div
              style={{
                fontSize: 38,
                fontWeight: 800,
                lineHeight: 1.1,
                color: "var(--md-primary)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {yuan(total)}
            </div>
          </div>
        </div>

        <button
          className="btn btn-checkout"
          disabled={cart.length === 0}
          onClick={onCheckout}
        >
          <span className="flex items-center gap-3">
            <Wallet size={28} strokeWidth={2.2} />
            结账
          </span>
          <span className="tile-label" style={{ fontSize: 13, opacity: 0.85 }}>
            完成本次交易并记入售出记录
          </span>
        </button>
      </div>
    </section>
  );
}
