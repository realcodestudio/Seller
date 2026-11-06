"use client";

import { useState } from "react";
import { ChevronDown, Download, Trash2, X } from "lucide-react";
import Tile from "./Tile";
import type { SaleRecord } from "@/lib/types";
import { PAYMENT_LABELS } from "@/lib/types";
import { formatTime, yuan } from "@/lib/storage";

interface Props {
  records: SaleRecord[];
  activityName: string;
  onDelete: (id: string) => void;
  onExport: () => void;
}

export default function RecordPanel({
  records,
  activityName,
  onDelete,
  onExport,
}: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const total = records.reduce((sum, r) => sum + r.total, 0);

  return (
    <section className="card flex-[2]">
      <div className="card-head">
        <div>
          <div className="t-display">记录</div>
          <div className="t-body">
            {activityName} · 共 {records.length} 笔 · 营业额 {yuan(total)}
          </div>
        </div>
        <Tile
          icon={Download}
          label="导出"
          tone="neutral"
          disabled={records.length === 0}
          onClick={onExport}
        />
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
                      className="badge badge-soft"
                      style={{
                        height: 34,
                        minWidth: 62,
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
                      maxHeight: open ? 560 : 0,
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
