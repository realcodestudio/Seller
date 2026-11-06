"use client";

import { useEffect, useState } from "react";
import { MonitorOff, Plus, ScanLine, Trash2 } from "lucide-react";
import Dialog from "./Dialog";
import ImageField from "./ImageField";
import Switch from "./Switch";
import Tile from "./Tile";
import { uid } from "@/lib/storage";
import type { Activity, Product } from "@/lib/types";

interface Props {
  open: boolean;
  activity: Activity | null;
  others: Activity[];
  onClose: () => void;
  onSave: (activity: Activity) => void;
}

const today = () => new Date().toISOString().slice(0, 10);

function emptyProduct(): Product {
  return { id: uid(), name: "", spec: "", price: 0, image: "" };
}

export default function ActivityForm({
  open,
  activity,
  others,
  onClose,
  onSave,
}: Props) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [scannerEnabled, setScannerEnabled] = useState(true);
  const [focusWatch, setFocusWatch] = useState(true);
  const [products, setProducts] = useState<Product[]>([emptyProduct()]);

  useEffect(() => {
    if (!open) return;
    setName(activity?.name ?? "");
    setDate(activity?.date ?? today());
    setNote(activity?.note ?? "");
    setScannerEnabled(activity?.scannerEnabled !== false);
    setFocusWatch(activity?.focusWatch !== false);
    setProducts(
      activity?.products.length ? activity.products.map((p) => ({ ...p })) : [emptyProduct()],
    );
  }, [open, activity]);

  const patch = (id: string, changes: Partial<Product>) =>
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)));

  const validProducts = products.filter((p) => p.name.trim() && p.price > 0);

  const seen = new Map<string, number>();
  for (const p of validProducts) {
    const code = p.barcode?.trim();
    if (code) seen.set(code, (seen.get(code) ?? 0) + 1);
  }
  const duplicates = [...seen].filter(([, n]) => n > 1).map(([c]) => c);
  const canSave =
    name.trim().length > 0 && validProducts.length > 0 && duplicates.length === 0;

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: activity?.id ?? uid(),
      name: name.trim(),
      date,
      note: note.trim() || undefined,
      scannerEnabled,
      focusWatch,
      products: validProducts.map((p) => ({
        ...p,
        name: p.name.trim(),
        spec: p.spec?.trim(),
        barcode: p.barcode?.trim() || undefined,
        image: p.image.trim(),
      })),
      createdAt: activity?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={880}
      title={activity ? "活动设置" : "新建活动"}
      subtitle="每场活动有各自的商品与价格，进入售货界面后仍可修改"
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-filled" onClick={submit} disabled={!canSave}>
            保存
          </button>
        </>
      }
    >
      <div className="grid gap-3" style={{ gridTemplateColumns: "2fr 1fr" }}>
        <div>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            活动名称
          </div>
          <input
            className="field"
            value={name}
            placeholder="例如：校园春季运动会"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            日期
          </div>
          <input
            className="field"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          备注 / 摊位
        </div>
        <input
          className="field"
          value={note}
          placeholder="选填"
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="grid gap-2" style={{ marginTop: 16 }}>
        <Switch
          checked={scannerEnabled}
          onChange={setScannerEnabled}
          icon={ScanLine}
          label="扫码枪模式"
          hint={
            scannerEnabled
              ? "已开启：扫到匹配条码的商品会自动加入购物车"
              : "关闭后扫码枪和手输条码都不会加入购物车"
          }
        />
        <Switch
          checked={focusWatch}
          onChange={setFocusWatch}
          icon={MonitorOff}
          label="焦点检测"
          hint={
            !scannerEnabled
              ? "扫码枪模式开启后才会压暗"
              : focusWatch
                ? "已开启：窗口失去焦点时整屏压暗，点回来即恢复"
                : "已关闭：焦点跑掉也不再压暗"
          }
        />
      </div>

      <div
        className="flex items-center justify-between"
        style={{ margin: "20px 0 8px" }}
      >
        <div className="t-title">商品与价格</div>
        {others.length > 0 && (
          <select
            className="chip"
            value=""
            onChange={(e) => {
              const src = others.find((a) => a.id === e.target.value);
              if (!src) return;
              setProducts((prev) => [
                ...prev.filter((p) => p.name.trim()),
                ...src.products.map((p) => ({ ...p, id: uid() })),
              ]);
            }}
          >
            <option value="">从其他活动复制…</option>
            {others.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}（{a.products.length} 个商品）
              </option>
            ))}
          </select>
        )}
      </div>

      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: "36px 1.15fr 0.75fr 88px 1fr 158px 46px" }}
      >
        <div className="t-label" style={{ opacity: 0.6 }} />
        <div className="t-label" style={{ opacity: 0.6 }}>商品名称</div>
        <div className="t-label" style={{ opacity: 0.6 }}>规格</div>
        <div className="t-label" style={{ opacity: 0.6 }}>单价</div>
        <div className="t-label" style={{ opacity: 0.6 }}>条码</div>
        <div className="t-label" style={{ opacity: 0.6 }}>货架图（本地选图+裁剪）</div>
        <div />

        {products.map((p) => (
          <div key={p.id} className="contents">
            <span
              className="badge badge-soft"
              style={{ alignSelf: "center", justifyContent: "center" }}
              title={p.barcode?.trim() ? `条码 ${p.barcode}` : "未录条码"}
            >
              {p.barcode?.trim() ? "条" : "●"}
            </span>
            <input
              className="field"
              value={p.name}
              placeholder="名称"
              onChange={(e) => patch(p.id, { name: e.target.value })}
            />
            <input
              className="field"
              value={p.spec ?? ""}
              placeholder="550ml"
              onChange={(e) => patch(p.id, { spec: e.target.value })}
            />
            <input
              className="field"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.5"
              value={p.price || ""}
              placeholder="0.00"
              onChange={(e) => patch(p.id, { price: Number(e.target.value) })}
            />
            <input
              className="field"
              inputMode="numeric"
              value={p.barcode ?? ""}
              placeholder="6901234567890"
              onChange={(e) => patch(p.id, { barcode: e.target.value })}
            />
            <ImageField
              compact
              value={p.image}
              name={p.name || "商品"}
              onChange={(next) => patch(p.id, { image: next })}
            />
            <button
              className="icon-btn"
              style={{ color: "var(--md-error)", alignSelf: "center" }}
              onClick={() =>
                setProducts((prev) => prev.filter((x) => x.id !== p.id))
              }
              aria-label="删除商品"
            >
              <Trash2 size={24} />
            </button>
          </div>
        ))}
      </div>

      <Tile
        icon={Plus}
        label="添加商品"
        tone="tonal"
        iconSize={24}
        style={{ marginTop: 14 }}
        onClick={() => setProducts((prev) => [...prev, emptyProduct()])}
      />

      {validProducts.length === 0 && (
        <div className="muted" style={{ marginTop: 10, color: "var(--md-error)" }}>
          至少填写一个有名称且单价大于 0 的商品
        </div>
      )}
      {duplicates.length > 0 && (
        <div className="muted" style={{ marginTop: 10, color: "var(--md-error)" }}>
          条码重复，扫码会无法确定商品：{duplicates.join("、")}
        </div>
      )}
    </Dialog>
  );
}
