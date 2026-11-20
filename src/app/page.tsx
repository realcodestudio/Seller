"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, LockOpen, Palette, Plus, Settings, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import ActivityForm from "@/components/ActivityForm";
import Dialog from "@/components/Dialog";
import MarqueeText from "@/components/MarqueeText";
import PresetExportDialog from "@/components/PresetExportDialog";
import PresetImportDialog from "@/components/PresetImportDialog";
import SaveChip from "@/components/SaveChip";
import SettingsDialog from "@/components/SettingsDialog";
import Tile from "@/components/Tile";
import Toast, { type ToastState } from "@/components/Toast";
import { downloadPresetJson, downloadPresetZip } from "@/lib/export-preset";
import { expandToViewport } from "@/lib/enter-expand";
import { activityCover } from "@/lib/product-image";
import type { PresetData } from "@/lib/import-preset";
import {
  cartKey,
  readCartSnapshot,
  shrinkEmbedded,
  useActivities,
  useRecords,
} from "@/lib/store";
import {
  formatTime,
  onStorageWarning,
  uid,
  writeSnapshot,
  yuan,
} from "@/lib/storage";
import { useFlipOrder } from "@/lib/use-flip";
import type { Activity, CartLine } from "@/lib/types";

export default function ActivityPicker() {
  const router = useRouter();
  const [activities, setActivities, activitiesReady] = useActivities();
  const [records, setRecords, recordsReady] = useRecords();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [exporting, setExporting] = useState<Activity | null>(null);
  const [exportCart, setExportCart] = useState<CartLine[]>([]);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const gridRef = useRef<HTMLElement | null>(null);
  useFlipOrder(gridRef);

  useEffect(() => onStorageWarning((text) => setToast({ text, tone: "warn" })), []);

  const revenue = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of records) {
      const cur = map.get(r.activityId) ?? { total: 0, count: 0 };
      map.set(r.activityId, { total: cur.total + r.total, count: cur.count + 1 });
    }
    return map;
  }, [records]);

  const save = (activity: Activity) => {
    setActivities((prev) => {
      const exists = prev.some((a) => a.id === activity.id);
      return exists
        ? prev.map((a) => (a.id === activity.id ? activity : a))
        : [activity, ...prev];
    });
    setFormOpen(false);
    setToast({ text: `已保存活动「${activity.name}」` });
  };

  const remove = (activity: Activity) => {
    setActivities((prev) => prev.filter((a) => a.id !== activity.id));
    setDeleting(null);
    setToast({ text: `已删除活动「${activity.name}」，售出记录保留`, tone: "warn" });
  };

  const reopen = (activity: Activity) => {
    setActivities((prev) =>
      prev.map((a) => (a.id === activity.id ? { ...a, ended: false, paused: false } : a)),
    );
    setToast({ text: `已重新开放「${activity.name}」` });
  };

  const exportPreset = async (kind: "json" | "zip") => {
    if (!exporting) return;
    const own = records.filter((r) => r.activityId === exporting.id);
    const file =
      kind === "json"
        ? await downloadPresetJson(exporting, own, exportCart)
        : await downloadPresetZip(exporting, own, exportCart);
    setExporting(null);
    setToast({ text: file ? `已导出 ${file}` : "已取消导出" });
  };

  /** 进活动界面就盖个时间戳，这张卡片下次排在最前；同时把卡片放大铺到整屏 */
  const openActivity = (activity: Activity, card: HTMLElement) => {
    expandToViewport(card, activity.cover || activityCover(activity.name, activity.date));
    const lastUsedAt = new Date().toISOString();
    setActivities((prev) =>
      prev.map((a) => (a.id === activity.id ? { ...a, lastUsedAt } : a)),
    );
    router.push(activity.ended ? `/summary/${activity.id}` : `/sale/${activity.id}`);
  };

  /** 用过的排最前（最近的一次第一），没进过的按活动日期从新到旧跟在后面 */
  const sorted = [...activities].sort((a, b) => {
    if (a.lastUsedAt !== b.lastUsedAt) {
      if (!a.lastUsedAt) return 1;
      if (!b.lastUsedAt) return -1;
      return b.lastUsedAt.localeCompare(a.lastUsedAt);
    }
    return b.date.localeCompare(a.date);
  });

  const applyPreset = async (preset: PresetData, mode: "overwrite" | "fresh") => {
    const collides = activities.some((a) => a.id === preset.activity.id);
    const id = mode === "fresh" && collides ? `a-${uid()}` : preset.activity.id;
    const activity: Activity = { ...preset.activity, id };
    const incoming = preset.records.map((r) => ({ ...r, activityId: id }));

    const activityStatus = await setActivities((prev) => {
      const exists = prev.some((a) => a.id === id);
      return exists
        ? prev.map((a) => (a.id === id ? activity : a))
        : [activity, ...prev];
    });
    if (activityStatus === "failed") {
      setToast({ text: "本机存储已满，先导出预设或删掉旧活动", tone: "warn" });
      return;
    }
    const recordsStatus = await setRecords((prev) =>
      [...prev.filter((r) => r.activityId !== id), ...incoming].sort((a, b) =>
        b.time.localeCompare(a.time),
      ),
    );
    if (recordsStatus === "failed") {
      setToast({ text: "活动已导入，售出记录没能写入本机存储", tone: "warn" });
      return;
    }
    const cartStatus = await writeSnapshot(cartKey(id), preset.cart, shrinkEmbedded);
    setImportOpen(false);
    setToast({
      text:
        cartStatus === "failed"
          ? `已导入「${activity.name}」，只有购物车未存`
          : `已导入「${activity.name}」，${incoming.length} 笔记录 · ${activity.products.length} 件商品`,
      tone: cartStatus === "failed" ? "warn" : "ok",
    });
  };

  return (
    <div className="min-h-screen">
      <header
        className="flex items-center justify-between"
        style={{
          padding: "20px 32px",
          background: "var(--md-surface)",
          borderBottom: "1px solid var(--md-outline-variant)",
        }}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={44} height={44} style={{ width: 44, height: 44 }} />
          <div>
            <div className="t-display">Seller</div>
            <div className="t-body">选择一场活动开始售货</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SaveChip />
          <Tile
            icon={Palette}
            label="外观设置"
            tone="neutral"
            onClick={() => setSettingsOpen(true)}
          />
          <Tile
            icon={Upload}
            label="导入预设"
            tone="tonal"
            disabled={!activitiesReady || !recordsReady}
            onClick={() => setImportOpen(true)}
          />
          <Tile
            icon={Plus}
            label="新建活动"
            tone="primary"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
        </div>
      </header>

      <main
        ref={gridRef}
        className="grid gap-4 p-8"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(400px, 1fr))" }}
      >
        {!activitiesReady && (
          <div className="muted" style={{ gridColumn: "1 / -1" }}>
            正在读取本机数据…
          </div>
        )}
        {activitiesReady &&
          sorted.map((a, i) => {
          const stat = revenue.get(a.id);
          return (
            <article
              key={a.id}
              data-flip-id={a.id}
              className="card activity-card"
              style={{
                position: "relative",
                overflow: "hidden",
                background: "var(--md-surface-container-low)",
                borderRadius: "var(--shape-xl)",
                padding: 20,
                gap: 12,
                cursor: "pointer",
                minHeight: 360,
                justifyContent: "flex-end",
                transition: "transform 180ms var(--ease-spring), box-shadow 180ms linear",
                animationDelay: `${Math.min(i, 7) * 55}ms`,
              }}
              onClick={(e) => openActivity(a, e.currentTarget)}
            >
              {/* 头图铺满整张卡片，没设图就用按活动名生成的底图 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={a.cover || activityCover(a.name, a.date)}
                alt=""
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  pointerEvents: "none",
                }}
              />
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  backdropFilter: "blur(16px)",
                  WebkitBackdropFilter: "blur(16px)",
                  maskImage: "linear-gradient(180deg, transparent 42%, rgba(0,0,0,.65) 58%, #000 76%)",
                  WebkitMaskImage:
                    "linear-gradient(180deg, transparent 42%, rgba(0,0,0,.65) 58%, #000 76%)",
                }}
              />
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  background:
                    "linear-gradient(180deg, rgba(254,247,255,0) 40%, rgba(254,247,255,.78) 58%, rgba(254,247,255,.95) 76%)",
                }}
              />
              <div className="flex items-start justify-between gap-3" style={{ position: "relative" }}>
                <div className="min-w-0">
                  <MarqueeText className="t-title" style={{ fontSize: 21 }}>
                    {a.name}
                  </MarqueeText>
                  <MarqueeText className="t-body" style={{ marginTop: 2 }}>
                    {a.date}
                    {a.note ? ` · ${a.note}` : ""}
                  </MarqueeText>
                </div>
                <div className="flex items-center gap-2" style={{ flex: "none" }}>
                  {a.ended && (
                    <span
                      className="badge"
                      style={{
                        background: "var(--md-surface-container-highest)",
                        color: "var(--md-on-surface-variant)",
                      }}
                    >
                      已结束
                    </span>
                  )}
                  {!a.ended && a.paused && (
                    <span
                      className="badge"
                      style={{
                        background: "var(--md-tertiary-container)",
                        color: "var(--md-on-tertiary-container)",
                      }}
                    >
                      休息中
                    </span>
                  )}
                  <span className="badge badge-soft">{a.products.length} 商品</span>
                </div>
              </div>

              <div
                className="flex items-end justify-between gap-3"
                style={{ position: "relative" }}
              >
                <div className="min-w-0">
                  <MarqueeText className="t-label" style={{ opacity: 0.65 }}>
                    已成交 {stat?.count ?? 0} 笔
                  </MarqueeText>
                  <MarqueeText
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: "var(--md-primary)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {yuan(stat?.total ?? 0)}
                  </MarqueeText>
                </div>
                <div className="flex items-end gap-2" style={{ flex: "none" }}>
                  {a.ended && (
                    <Tile
                      icon={LockOpen}
                      label="重新开放"
                      iconOnly
                      tone="tertiary"
                      onClick={(e) => {
                        e.stopPropagation();
                        reopen(a);
                      }}
                    />
                  )}
                  <Tile
                    icon={Settings}
                    label="活动设置"
                    iconOnly
                    tone="neutral"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(a);
                      setFormOpen(true);
                    }}
                  />
                  <Tile
                    icon={Download}
                    label="导出预设"
                    iconOnly
                    tone="tonal"
                    onClick={async (e) => {
                      e.stopPropagation();
                      const snapshot = await readCartSnapshot(a.id);
                      setExportCart(snapshot);
                      setExporting(a);
                    }}
                  />
                  <Tile
                    icon={Trash2}
                    label="删除"
                    iconOnly
                    tone="danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleting(a);
                    }}
                  />
                </div>
              </div>
            </article>
          );
          })}

        <button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          style={{
            minHeight: 200,
            borderRadius: "var(--shape-xl)",
            border: "2px dashed var(--md-outline-variant)",
            background: "var(--md-surface-container-low)",
            color: "var(--md-on-surface-variant)",
            fontSize: 17,
            fontWeight: 650,
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            transition: "transform 180ms var(--ease-spring)",
          }}
        >
          <Plus size={44} strokeWidth={1.8} />
          新建一场活动
        </button>
      </main>

      <ActivityForm
        open={formOpen}
        activity={editing}
        onClose={() => setFormOpen(false)}
        onSave={save}
      />
      <PresetExportDialog
        open={exporting !== null}
        activity={exporting}
        records={exporting ? records.filter((r) => r.activityId === exporting.id) : []}
        cart={exportCart}
        onClose={() => setExporting(null)}
        onPick={exportPreset}
      />
      <PresetImportDialog
        open={importOpen}
        activities={activities}
        onClose={() => setImportOpen(false)}
        onImport={applyPreset}
      />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onNotify={(text) => setToast({ text, tone: "warn" })}
      />
      {/* 点一下垃圾桶只算「想删」，摊开后果再确认一次 */}
      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        width={480}
        title="删除这场活动？"
        subtitle={deleting ? `${deleting.name} · ${deleting.date}` : undefined}
        footer={
          <>
            <button className="btn btn-text" onClick={() => setDeleting(null)}>
              取消
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                if (deleting) remove(deleting);
              }}
            >
              确认删除
            </button>
          </>
        }
      >
        {deleting && (
          <>
            <div className="t-body">
              这场活动有 {deleting.products.length} 件货物，已成交{" "}
              {revenue.get(deleting.id)?.count ?? 0} 笔 ·{" "}
              {yuan(revenue.get(deleting.id)?.total ?? 0)}。
            </div>
            <div
              className="t-body"
              style={{ marginTop: 12, color: "var(--md-error)", fontWeight: 700 }}
            >
              活动本身、货物与价格设置一并删除，无法恢复。
            </div>
            <div className="muted" style={{ marginTop: 6 }}>
              售出记录保留，报表与导出预设里仍能查到这一场。
            </div>
          </>
        )}
      </Dialog>
      <Toast toast={toast} />

      <footer className="muted" style={{ padding: "0 32px 24px" }}>
        数据保存在本机浏览器中 · 最近更新{" "}
        {records[0] ? formatTime(records[0].time) : "尚无成交"}
      </footer>
    </div>
  );
}
