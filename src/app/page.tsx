"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Settings, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import ActivityForm from "@/components/ActivityForm";
import PresetExportDialog from "@/components/PresetExportDialog";
import PresetImportDialog from "@/components/PresetImportDialog";
import SaveChip from "@/components/SaveChip";
import Tile from "@/components/Tile";
import Toast, { type ToastState } from "@/components/Toast";
import { downloadPresetJson, downloadPresetZip } from "@/lib/export-preset";
import type { PresetData } from "@/lib/import-preset";
import {
  activitiesKey,
  cartKey,
  readCartSnapshot,
  recordsKey,
  shrinkEmbedded,
  useActivities,
  useRecords,
} from "@/lib/store";
import {
  formatTime,
  onStorageWarning,
  saveStatus,
  uid,
  writeSnapshot,
  yuan,
} from "@/lib/storage";
import type { Activity, CartLine } from "@/lib/types";

export default function ActivityPicker() {
  const router = useRouter();
  const [activities, setActivities, activitiesReady] = useActivities();
  const [records, setRecords, recordsReady] = useRecords();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [exporting, setExporting] = useState<Activity | null>(null);
  const [exportCart, setExportCart] = useState<CartLine[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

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
    setToast({ text: `已删除活动「${activity.name}」，售出记录保留`, tone: "warn" });
  };

  const exportPreset = (kind: "json" | "zip") => {
    if (!exporting) return;
    const own = records.filter((r) => r.activityId === exporting.id);
    const file =
      kind === "json"
        ? downloadPresetJson(exporting, own, exportCart)
        : downloadPresetZip(exporting, own, exportCart);
    setExporting(null);
    setToast({ text: `已导出 ${file}` });
  };

  const sorted = [...activities].sort((a, b) => b.date.localeCompare(a.date));

  const applyPreset = (preset: PresetData, mode: "overwrite" | "fresh") => {
    const collides = activities.some((a) => a.id === preset.activity.id);
    const id = mode === "fresh" && collides ? `a-${uid()}` : preset.activity.id;
    const activity: Activity = { ...preset.activity, id };
    const incoming = preset.records.map((r) => ({ ...r, activityId: id }));

    setActivities((prev) => {
      const exists = prev.some((a) => a.id === id);
      return exists
        ? prev.map((a) => (a.id === id ? activity : a))
        : [activity, ...prev];
    });
    if (saveStatus(activitiesKey) === "failed") {
      setToast({ text: "本机存储已满，请先导出预设、删掉旧活动再导入", tone: "warn" });
      return;
    }
    setRecords((prev) =>
      [...prev.filter((r) => r.activityId !== id), ...incoming].sort((a, b) =>
        b.time.localeCompare(a.time),
      ),
    );
    if (saveStatus(recordsKey) === "failed") {
      setToast({ text: "活动已导入，但售出记录没能写进本机存储，请腾空间后重试", tone: "warn" });
      return;
    }
    const cartStatus = writeSnapshot(cartKey(id), preset.cart, shrinkEmbedded);
    setImportOpen(false);
    setToast({
      text:
        cartStatus === "failed"
          ? `已导入「${activity.name}」，只有购物车没存下`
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
          <img src="/icon.svg" alt="" width={44} height={44} style={{ width: 44, height: 44 }} />
          <div>
            <div className="t-display">Seller</div>
            <div className="t-body">选择一场活动开始售货</div>
          </div>
        </div>
        <div className="flex items-end gap-3">
          <SaveChip />
          <Tile
            icon={Upload}
            label="导入预设"
            tone="tonal"
            iconSize={24}
            disabled={!activitiesReady || !recordsReady}
            onClick={() => setImportOpen(true)}
          />
          <Tile
            icon={Plus}
            label="新建活动"
            tone="primary"
            iconSize={24}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
        </div>
      </header>

      <main
        className="grid gap-4 p-8"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}
      >
        {sorted.map((a) => {
          const stat = revenue.get(a.id);
          return (
            <article
              key={a.id}
              className="card"
              style={{
                background: "var(--md-surface-container-low)",
                borderRadius: "var(--shape-xl)",
                padding: 20,
                gap: 12,
                cursor: "pointer",
                transition: "transform 180ms var(--ease-spring), box-shadow 180ms linear",
              }}
              onClick={() => router.push(`/sale/${a.id}`)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="t-title" style={{ fontSize: 21 }}>
                    {a.name}
                  </div>
                  <div className="t-body" style={{ marginTop: 2 }}>
                    {a.date}
                    {a.note ? ` · ${a.note}` : ""}
                  </div>
                </div>
                <span className="badge badge-soft">{a.products.length} 商品</span>
              </div>

              <div
                className="flex items-end justify-between"
                style={{ marginTop: "auto" }}
              >
                <div>
                  <div className="t-label" style={{ opacity: 0.65 }}>
                    已成交 {stat?.count ?? 0} 笔
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: "var(--md-primary)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {yuan(stat?.total ?? 0)}
                  </div>
                </div>
                <div className="flex flex-wrap items-end justify-end gap-3">
                  <Tile
                    icon={Settings}
                    label="活动设置"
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
                    tone="tonal"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExporting(a);
                      setExportCart(readCartSnapshot(a.id));
                    }}
                  />
                  <Tile
                    icon={Trash2}
                    label="删除"
                    tone="danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      remove(a);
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
            background: "transparent",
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
        others={activities.filter((a) => a.id !== editing?.id)}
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
      <Toast toast={toast} />

      <footer className="muted" style={{ padding: "0 32px 24px" }}>
        数据保存在本机浏览器中 · 最近更新{" "}
        {records[0] ? formatTime(records[0].time) : "尚无成交"}
      </footer>
    </div>
  );
}
