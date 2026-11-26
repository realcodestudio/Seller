"use client";

import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Clock, Download, Package, Store, Trophy, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Tile from "@/components/Tile";
import LoadingScreen from "@/components/LoadingScreen";
import Toast, { type ToastState } from "@/components/Toast";
import { downloadRecordsXlsx } from "@/lib/export-xlsx";
import { useOpenTransition, useOpeningHold } from "@/lib/open-transition";
import { productImage } from "@/lib/product-image";
import { stockLines, stockFlag, stockNote, type StockLine } from "@/lib/stock";
import { useActivities, useRecords } from "@/lib/store";
import { yuan } from "@/lib/storage";

const RANK_TONES = [
  ["var(--md-primary-container)", "var(--md-on-primary-container)"],
  ["var(--md-tertiary-container)", "var(--md-on-tertiary-container)"],
  ["var(--md-secondary-container)", "var(--md-on-secondary-container)"],
] as const;

function every(ms: number): string {
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total} 秒`;
  const m = Math.floor(total / 60);
  if (m < 60) return total % 60 ? `${m} 分 ${total % 60} 秒` : `${m} 分`;
  return m % 60 ? `${Math.floor(m / 60)} 小时 ${m % 60} 分` : `${Math.floor(m / 60)} 小时`;
}

const hhmm = (ms: number) =>
  new Date(ms).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });

/** 卖超和售罄要紧，其余状况淡标 */
const stockTone = (line: StockLine) => {
  const flag = stockFlag(line);
  if (flag === "over") return { color: "var(--md-error)", fontWeight: 800 };
  if (flag === "sold-out") return { color: "var(--md-error)", fontWeight: 700 };
  return { color: "var(--md-on-surface-variant)", fontWeight: 600 };
};

const STOCK_GRID = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) 92px 92px 92px minmax(128px, 1fr)",
  gap: 12,
} as const;

const NUM = { textAlign: "right", fontVariantNumeric: "tabular-nums" } as const;

export default function ClosingReport() {
  const params = useParams<{ id: string }>();
  const activityId = params?.id ?? "";
  const [activities, , activitiesReady] = useActivities();
  const [allRecords, , ready] = useRecords();
  const [toast, setToast] = useState<ToastState | null>(null);
  /** 从活动卡片开灯放大地进来，加载屏先停一会再放内容 */
  const pageRef = useOpenTransition<HTMLDivElement>();
  const held = useOpeningHold();

  const activity = activities.find((a) => a.id === activityId);

  const stats = useMemo(() => {
    const records = allRecords.filter((r) => r.activityId === activityId);
    const times = records
      .map((r) => new Date(r.time).getTime())
      .sort((a, b) => a - b);
    const board = new Map<
      string,
      { id: string; name: string; image: string; qty: number; amount: number }
    >();
    for (const r of records) {
      for (const l of r.lines) {
        // 售出记录里不存图片，按原商品 id 回到活动商品上取
        const key = l.sourceId ?? l.productId;
        const product = activity?.products.find((p) => p.id === key);
        const cur =
          board.get(key) ??
          {
            id: key,
            name: product?.name ?? l.name,
            image: productImage(product?.name ?? l.name, product?.image),
            qty: 0,
            amount: 0,
          };
        cur.qty += l.qty;
        cur.amount += l.price * l.qty;
        board.set(key, cur);
      }
    }
    return {
      records,
      count: records.length,
      revenue: records.reduce((sum, r) => sum + r.total, 0),
      /** 整单优惠减掉多少，原价就是实收加回来 */
      off: records.reduce((sum, r) => sum + (r.disc?.off ?? 0), 0),
      pieces: records.reduce((sum, r) => sum + r.count, 0),
      stock: stockLines(activity?.products ?? [], records),
      top: [...board.values()].sort((a, b) => b.qty - a.qty).slice(0, 3),
      gap: times.length >= 2 ? (times[times.length - 1] - times[0]) / (times.length - 1) : 0,
      span: times.length ? times[times.length - 1] - times[0] : 0,
      first: times[0] ?? 0,
      last: times[times.length - 1] ?? 0,
    };
  }, [activity, activityId, allRecords]);

  /** 合计只统计录过进货件数的货物 */
  const totalsStock = useMemo(() => {
    const tracked = stats.stock.filter((l) => l.view.tracked);
    return {
      bought: tracked.reduce((sum, l) => sum + l.view.left + l.view.sold, 0),
      sold: stats.stock.reduce((sum, l) => sum + l.view.sold, 0),
      left: tracked.reduce((sum, l) => sum + l.view.left, 0),
    };
  }, [stats.stock]);

  const exportSheet = useCallback(async () => {
    if (stats.records.length === 0) {
      setToast({ text: "本场还没有成交", tone: "warn" });
      return;
    }
    const file = await downloadRecordsXlsx(activity, stats.records);
    setToast({
      text: file ? `已导出 ${stats.records.length} 条售出记录` : "已取消导出",
    });
  }, [activity, stats.records]);

  if (!ready || !activitiesReady || held) {
    return <LoadingScreen ref={pageRef} label="正在读取本地数据" />;
  }

  if (!activity) {
    return (
      <div style={{ padding: 32 }}>
        <div className="t-display">找不到这场活动</div>
        <div className="muted" style={{ margin: "8px 0 20px" }}>
          它可能已被删除。
        </div>
        <Link href="/">
          <Tile icon={ArrowLeft} label="活动列表" tone="tonal" />
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen" ref={pageRef}>
      <header
        className="flex items-center justify-between"
        style={{
          padding: "20px 32px",
          background: "var(--md-surface)",
          borderBottom: "1px solid var(--md-outline-variant)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: "var(--shape-m)",
              background: "var(--md-tertiary)",
              color: "#fff",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Store size={24} strokeWidth={2.4} />
          </div>
          <div>
            <div className="t-display">活动总结</div>
            <div className="t-body">
              {activity.name} · {activity.date}
              {activity.note ? ` · ${activity.note}` : ""}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Tile
            icon={Download}
            label="下载售出记录"
            hint={`${stats.count} 条 xlsx`}
            tone="primary"
            onClick={exportSheet}
          />
          <Link href={`/sale/${activity.id}`}>
            <Tile icon={ArrowLeft} label="继续售货" tone="neutral" />
          </Link>
          <Link href="/">
            <Tile icon={Store} label="活动列表" tone="tonal" />
          </Link>
        </div>
      </header>

      <main
        style={{
          padding: "32px 32px 48px",
          maxWidth: 1120,
          margin: "0 auto",
          display: "grid",
          gap: 20,
        }}
      >
        <section
          style={{
            padding: "32px 36px",
            borderRadius: "var(--shape-xxl)",
            background: "var(--md-primary-container)",
            color: "var(--md-on-primary-container)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 24,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div className="flex items-center gap-2" style={{ opacity: 0.8 }}>
              <Wallet size={22} strokeWidth={2.4} />
              <span className="t-label">总营销额</span>
            </div>
            <div
              style={{
                fontSize: 68,
                lineHeight: 1.05,
                fontWeight: 800,
                marginTop: 8,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {yuan(stats.revenue)}
            </div>
          </div>
          <div style={{ textAlign: "right", fontSize: 16, opacity: 0.85 }}>
            <div>{stats.count} 笔成交</div>
            <div style={{ marginTop: 4 }}>{stats.pieces} 件商品</div>
            {stats.off > 0 && (
              <div style={{ marginTop: 4 }}>整单优惠 减 {yuan(stats.off)}</div>
            )}
            <div style={{ marginTop: 4 }}>
              {stats.first ? `${hhmm(stats.first)} 开张 · ${hhmm(stats.last)} 最后一单` : "还没有成交"}
            </div>
          </div>
        </section>

        <section
          style={{
            padding: "26px 30px",
            borderRadius: "var(--shape-xl)",
            background: "var(--md-surface-container-low)",
            border: "1px solid var(--md-outline-variant)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
            flexWrap: "wrap",
          }}
        >
          <div className="flex items-center gap-3">
            <Clock size={26} strokeWidth={2.4} color="var(--md-secondary)" />
            <div>
              <div className="t-title">平均多久来一单</div>
              <div className="muted" style={{ marginTop: 4 }}>
                {stats.count >= 2
                  ? `首末两单相隔 ${every(stats.span)}`
                  : "两笔以上成交才有间隔"}
              </div>
            </div>
          </div>
          <div
            style={{
              fontSize: 44,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {stats.gap ? every(stats.gap) : "—"}
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2" style={{ margin: "8px 0 14px" }}>
            <Trophy size={24} strokeWidth={2.4} color="var(--md-tertiary)" />
            <div className="t-display" style={{ fontSize: 26 }}>
              销量前三
            </div>
            <span className="muted">按售出件数</span>
          </div>

          {stats.top.length === 0 ? (
            <div
              className="muted"
              style={{
                padding: 32,
                textAlign: "center",
                borderRadius: "var(--shape-xl)",
                background: "var(--md-surface-container-low)",
                border: "1px dashed var(--md-outline-variant)",
              }}
            >
              本场没有售出商品
            </div>
          ) : (
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))" }}
            >
              {stats.top.map((p, i) => (
                <article
                  key={p.id}
                  style={{
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    padding: 16,
                    borderRadius: "var(--shape-xl)",
                    background: "var(--md-surface-container-low)",
                    border: "1px solid var(--md-outline-variant)",
                  }}
                >
                  <span
                    className="badge"
                    style={{
                      position: "absolute",
                      top: 24,
                      left: 24,
                      width: 38,
                      height: 38,
                      fontSize: 18,
                      background: RANK_TONES[i][0],
                      color: RANK_TONES[i][1],
                    }}
                  >
                    {i + 1}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="goods-img" src={p.image} alt={p.name} />
                  <div className="truncate" style={{ fontWeight: 800, fontSize: 20 }}>
                    {p.name}
                  </div>
                  <div
                    className="grid"
                    style={{
                      gridTemplateColumns: "1fr 1fr",
                      gap: 10,
                      marginTop: "auto",
                      paddingTop: 12,
                      borderTop: "1px solid var(--md-outline-variant)",
                    }}
                  >
                    <div>
                      <div className="t-label" style={{ opacity: 0.7 }}>
                        本品营销额
                      </div>
                      <div
                        style={{
                          fontSize: 24,
                          fontWeight: 800,
                          color: "var(--md-primary)",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {yuan(p.amount)}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="t-label" style={{ opacity: 0.7 }}>
                        总数量
                      </div>
                      <div
                        style={{
                          fontSize: 24,
                          fontWeight: 800,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {p.qty}
                        <span style={{ fontSize: 14, marginLeft: 3 }}>件</span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
        <section>
          <div className="flex items-center gap-2" style={{ margin: "8px 0 14px" }}>
            <Package size={24} strokeWidth={2.4} color="var(--md-secondary)" />
            <div className="t-display" style={{ fontSize: 26 }}>
              库存结存
            </div>
          </div>

          {stats.stock.length === 0 ? (
            <div
              className="muted"
              style={{
                padding: 32,
                textAlign: "center",
                borderRadius: "var(--shape-xl)",
                background: "var(--md-surface-container-low)",
                border: "1px dashed var(--md-outline-variant)",
              }}
            >
              没有货物录过进货件数
            </div>
          ) : (
            <div
              style={{
                borderRadius: "var(--shape-xl)",
                border: "1px solid var(--md-outline-variant)",
                background: "var(--md-surface-container-low)",
                overflow: "hidden",
              }}
            >
              <div
                className="t-label"
                style={{
                  ...STOCK_GRID,
                  padding: "14px 24px",
                  background: "var(--md-surface-container)",
                  borderBottom: "1px solid var(--md-outline-variant)",
                }}
              >
                <span>商品</span>
                <span style={{ textAlign: "right" }}>进货</span>
                <span style={{ textAlign: "right" }}>已售</span>
                <span style={{ textAlign: "right" }}>结存</span>
                <span>状态</span>
              </div>

              {stats.stock.map((line, i) => (
                <div
                  key={`${line.name}-${i}`}
                  style={{
                    ...STOCK_GRID,
                    alignItems: "center",
                    padding: "14px 24px",
                    fontSize: 18,
                    borderTop: i ? "1px solid var(--md-outline-variant)" : undefined,
                  }}
                >
                  <div className="truncate" style={{ fontWeight: 700 }}>
                    {line.name}
                  </div>
                  <div style={NUM}>{line.view.tracked ? line.view.left + line.view.sold : "—"}</div>
                  <div style={NUM}>{line.view.sold}</div>
                  <div
                    style={{
                      ...NUM,
                      fontWeight: 800,
                      color: line.view.tracked && line.view.left < 0 ? "var(--md-error)" : undefined,
                    }}
                  >
                    {line.view.tracked ? line.view.left : "—"}
                  </div>
                  <div className="truncate" style={stockTone(line)}>
                    {stockNote(line) || "—"}
                  </div>
                </div>
              ))}

              <div
                style={{
                  ...STOCK_GRID,
                  alignItems: "center",
                  padding: "16px 24px",
                  background: "var(--md-surface-container)",
                  borderTop: "1px solid var(--md-outline-variant)",
                  fontWeight: 800,
                }}
              >
                <div>合计（{stats.stock.length} 件商品）</div>
                <div style={NUM}>{totalsStock.bought}</div>
                <div style={NUM}>{totalsStock.sold}</div>
                <div style={{ ...NUM, color: totalsStock.left < 0 ? "var(--md-error)" : undefined }}>
                  {totalsStock.left}
                </div>
                <div />
              </div>
            </div>
          )}
        </section>
      </main>

      <Toast toast={toast} />
    </div>
  );
}
