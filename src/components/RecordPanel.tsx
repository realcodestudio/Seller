"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Download, ScrollText, Trash2, X } from "lucide-react";
import Tile from "./Tile";
import type { SaleRecord } from "@/lib/types";
import { PAYMENT_BADGES, PAYMENT_LABELS } from "@/lib/types";
import { formatTime, yuan } from "@/lib/storage";

interface Props {
  records: SaleRecord[];
  activityName: string;
  onDelete: (id: string) => void;
  onExport: () => void;
  /** 审计模式：每笔给 ✓/✗ 核对按钮，并可改支付单号与备注 */
  audit?: boolean;
  onUpdate?: (id: string, changes: Partial<SaleRecord>) => void;
  /** 传入后记录区自己就有一枚审计开关，不用等休息屏保 */
  onToggleAudit?: () => void;
  /** 收起时只留一条摘要栏，把高度还给货架 */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

type DraftKey = "payNo" | "note";

function DraftField({
  label,
  placeholder,
  ariaLabel,
  value,
  onDraft,
  onCommit,
}: {
  label: string;
  placeholder: string;
  ariaLabel: string;
  value: string;
  onDraft: (text: string) => void;
  onCommit: () => void;
}) {
  return (
    <div className="flex items-center gap-3" style={{ padding: "12px 4px 0" }}>
      <span className="muted t-label" style={{ flex: "none" }}>
        {label}
      </span>
      <input
        className="field"
        style={{ flex: 1, minHeight: 44 }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onDraft(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onCommit();
          e.currentTarget.blur();
        }}
      />
    </div>
  );
}

export default function RecordPanel({
  records,
  activityName,
  onDelete,
  onExport,
  audit,
  onUpdate,
  onToggleAudit,
  collapsed,
  onToggleCollapsed,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  /** 逐字提交会把一次改动拆成几十次写盘，先攒在本地，失焦或回车再交 */
  const [drafts, setDrafts] = useState<Record<DraftKey, Record<string, string>>>({
    payNo: {},
    note: {},
  });
  const total = records.reduce((sum, r) => sum + r.total, 0);
  const checked = records.reduce((sum, r) => sum + (r.audit ? 1 : 0), 0);
  const bad = records.reduce((sum, r) => sum + (r.audit === "bad" ? 1 : 0), 0);

  const commitField = (r: SaleRecord, key: DraftKey) => {
    const raw = drafts[key][r.id];
    if (raw === undefined) return;
    const next = raw.trim();
    if (next === (r[key] ?? "")) return;
    onUpdate?.(r.id, { [key]: next || undefined } as Partial<SaleRecord>);
  };

  const setAudit = (r: SaleRecord, value: "ok" | "bad") =>
    onUpdate?.(r.id, { audit: r.audit === value ? undefined : value });

  if (collapsed) {
    return (
      <section
        className="card"
        style={{ flex: "none", cursor: "pointer" }}
        onClick={onToggleCollapsed}
      >
        <div
          className="card-head"
          style={{ padding: "10px 16px 10px 20px", gap: 16 }}
        >
          <div className="flex items-center gap-3" style={{ minWidth: 0, flex: 1 }}>
            <span className="t-title" style={{ flex: "none" }}>
              记录
            </span>
            <span className="muted truncate">
              共 {records.length} 笔 · 营业额 {yuan(total)}
              {audit && records.length > 0 && ` · 待核 ${records.length - checked}`}
            </span>
          </div>
          <span
            className="icon-btn"
            style={{ flex: "none", pointerEvents: "none", background: "transparent" }}
            aria-hidden
          >
            <ChevronUp size={26} strokeWidth={2.4} />
          </span>
        </div>
      </section>
    );
  }

  return (
    <section className="card flex-[2]">
      <div className="card-head">
        <div>
          <div className="t-display">记录</div>
          <div className="t-body">
            {activityName} · 共 {records.length} 笔 · 营业额 {yuan(total)}
            {audit &&
              records.length > 0 &&
              ` · 已核对 ${checked} · 异常 ${bad} · 待核 ${records.length - checked}`}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {onToggleCollapsed && (
            <Tile
              icon={ChevronDown}
              label="收起"
              tone="neutral"
              iconOnly
              title="收起记录，让出货架高度"
              onClick={onToggleCollapsed}
            />
          )}
          {onToggleAudit && (
            <Tile
              icon={ScrollText}
              label={audit ? "退出审计" : "审计"}
              tone={audit ? "primary" : "neutral"}
              onClick={onToggleAudit}
            />
          )}
          <Tile
            icon={Download}
            label="导出"
            tone="neutral"
            disabled={records.length === 0}
            onClick={onExport}
          />
        </div>
      </div>

      <div className="card-body">
        {records.length === 0 ? (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>
            暂无售出记录，本场活动结账后会自动记入这里
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {records.map((r) => {
              const open = openId === r.id;
              return (
                <li
                  key={r.id}
                  className={`row ${open ? "row-open" : ""}`}
                  style={{ padding: "10px 8px", marginBottom: 4 }}
                >
                  <div
                    className="flex items-center gap-3 cursor-pointer"
                    onClick={() => {
                      setOpenId(open ? null : r.id);
                      setConfirmId(null);
                    }}
                  >
                    <span
                      className={`badge ${PAYMENT_BADGES[r.payment]}`}
                      style={{
                        height: 34,
                        minWidth: 62,
                        padding: "0 12px",
                        fontSize: 14,
                        fontWeight: 700,
                      }}
                    >
                      {PAYMENT_LABELS[r.payment]}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div style={{ fontWeight: 700, fontSize: 15 }}>
                        {r.orderNo}
                      </div>
                      <div className="muted">
                        {formatTime(r.time)} · {r.count} 件 ·{" "}
                        {r.lines
                          .map((l) => `${l.name} ${yuan(l.price)}×${l.qty}`)
                          .join("，")}
                      </div>
                      {r.cash && (
                        <div
                          className="muted"
                          style={{
                            fontWeight: 650,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          收款 {yuan(r.cash.given)} · 找零 {yuan(r.cash.change)}
                        </div>
                      )}
                      {r.disc && (
                        <div
                          className="muted"
                          style={{
                            fontWeight: 650,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {r.disc.label} 减 {yuan(r.disc.off)}
                        </div>
                      )}
                      {r.note && (
                        <div
                          className="muted"
                          style={{
                            fontWeight: 650,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          备注：{r.note}
                        </div>
                      )}
                    </div>
                    <div className="t-price">{yuan(r.total)}</div>
                    {audit && (
                      <>
                        <button
                          className="icon-btn"
                          style={
                            r.audit === "ok"
                              ? {
                                  background: "var(--md-success-container)",
                                  color: "var(--md-success)",
                                }
                              : undefined
                          }
                          title={
                            r.audit === "ok" ? "已核对无误，再点取消" : "核对无误"
                          }
                          aria-label={
                            r.audit === "ok"
                              ? `取消 ${r.orderNo} 的核对结果`
                              : `把 ${r.orderNo} 标记为核对无误`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setAudit(r, "ok");
                          }}
                        >
                          <Check size={24} strokeWidth={2.6} />
                        </button>
                        <button
                          className="icon-btn"
                          style={
                            r.audit === "bad"
                              ? {
                                  background: "var(--md-error-container)",
                                  color: "var(--md-error)",
                                }
                              : undefined
                          }
                          title={r.audit === "bad" ? "已标记异常，再点取消" : "标记异常"}
                          aria-label={
                            r.audit === "bad"
                              ? `取消 ${r.orderNo} 的异常标记`
                              : `把 ${r.orderNo} 标记为异常`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setAudit(r, "bad");
                          }}
                        >
                          <X size={24} strokeWidth={2.6} />
                        </button>
                      </>
                    )}
                    <span
                      className="icon-btn"
                      style={{
                        pointerEvents: "none",
                        background: "transparent",
                        transition: "transform 180ms var(--ease-spring)",
                        transform: open ? "rotate(180deg)" : "none",
                      }}
                    >
                      <ChevronDown size={22} />
                    </span>
                  </div>

                  <div
                    style={{
                      maxHeight: open ? (audit ? 780 : 560) : 0,
                      opacity: open ? 1 : 0,
                      overflow: "hidden",
                      transition:
                        "max-height 220ms var(--ease-standard), opacity 180ms linear",
                    }}
                  >
                    <div
                      style={{
                        margin: "10px 0 2px",
                        padding: "14px 16px",
                        borderRadius: "var(--shape-m)",
                        background: "var(--md-surface-container-highest)",
                      }}
                    >
                      <div
                        className="grid items-center gap-x-3 gap-y-2"
                        style={{ gridTemplateColumns: "1fr 86px 56px 86px" }}
                      >
                        <span className="muted t-label">商品</span>
                        <span className="muted t-label" style={{ textAlign: "right" }}>
                          单价
                        </span>
                        <span className="muted t-label" style={{ textAlign: "right" }}>
                          数量
                        </span>
                        <span className="muted t-label" style={{ textAlign: "right" }}>
                          小计
                        </span>

                        {r.lines.map((l) => (
                          <div key={l.productId} className="contents">
                            <span style={{ fontSize: 14 }}>
                              {l.name}
                              {l.once && (
                                <span className="muted" style={{ marginLeft: 4 }}>
                                  （单次价）
                                </span>
                              )}
                            </span>
                            <span
                              style={{
                                fontSize: 14,
                                textAlign: "right",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {yuan(l.price)}
                              {l.once && l.listPrice !== undefined && (
                                <span
                                  className="muted"
                                  style={{
                                    display: "block",
                                    textDecoration: "line-through",
                                  }}
                                >
                                  {yuan(l.listPrice)}
                                </span>
                              )}
                            </span>
                            <span
                              style={{
                                fontSize: 14,
                                textAlign: "right",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              ×{l.qty}
                            </span>
                            <span
                              style={{
                                fontSize: 14,
                                fontWeight: 700,
                                textAlign: "right",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {yuan(l.price * l.qty)}
                            </span>
                          </div>
                        ))}

                        {r.disc && (
                          <div className="contents">
                            <span
                              className="muted"
                              style={{ gridColumn: "1 / 4", fontSize: 14 }}
                            >
                              整单优惠 · {r.disc.label}（原价 {yuan(r.disc.base)}）
                            </span>
                            <span
                              style={{
                                textAlign: "right",
                                fontSize: 14,
                                fontWeight: 700,
                                color: "var(--md-error)",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              −{yuan(r.disc.off)}
                            </span>
                          </div>
                        )}

                        <div className="divider" style={{ gridColumn: "1 / -1" }} />

                        <span className="t-label" style={{ gridColumn: "1 / 4" }}>
                          合计 {r.count} 件
                        </span>
                        <span
                          style={{
                            textAlign: "right",
                            fontWeight: 800,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {yuan(r.total)}
                        </span>
                      </div>
                    </div>

                    {audit && (
                      <>
                        <DraftField
                          label="支付单号"
                          placeholder="微信/支付宝交易单号，可留空"
                          ariaLabel={`填写 ${r.orderNo} 的支付平台交易单号`}
                          value={drafts.payNo[r.id] ?? r.payNo ?? ""}
                          onDraft={(text) =>
                            setDrafts((prev) => ({
                              ...prev,
                              payNo: { ...prev.payNo, [r.id]: text },
                            }))
                          }
                          onCommit={() => commitField(r, "payNo")}
                        />
                        <DraftField
                          label="备注"
                          placeholder="本笔备注"
                          ariaLabel={`修改 ${r.orderNo} 的备注`}
                          value={drafts.note[r.id] ?? r.note ?? ""}
                          onDraft={(text) =>
                            setDrafts((prev) => ({
                              ...prev,
                              note: { ...prev.note, [r.id]: text },
                            }))
                          }
                          onCommit={() => commitField(r, "note")}
                        />
                      </>
                    )}

                    <div
                      className="flex items-center gap-3"
                      style={{ padding: "12px 4px 2px" }}
                    >
                      {confirmId === r.id ? (
                        <>
                          <span
                            style={{
                              flex: 1,
                              fontSize: 14,
                              fontWeight: 700,
                              color: "var(--md-error)",
                            }}
                          >
                            确认删除这笔记录？删除后不可恢复
                          </span>
                          <Tile
                            icon={Trash2}
                            label="确认删除"
                            tone="danger"
                            onClick={() => {
                              setConfirmId(null);
                              setOpenId(null);
                              onDelete(r.id);
                            }}
                          />
                          <Tile
                            icon={X}
                            label="取消"
                            tone="neutral"
                            onClick={() => setConfirmId(null)}
                          />
                        </>
                      ) : (
                        <>
                          <span className="muted" style={{ flex: 1 }}>
                            删除需二次确认
                          </span>
                          <Tile
                            icon={Trash2}
                            label="删除记录"
                            tone="danger"
                            onClick={() => setConfirmId(r.id)}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
