"use client";

import { useEffect, useState } from "react";
import { MonitorOff, ScanLine } from "lucide-react";
import CoverField from "./CoverField";
import Dialog from "./Dialog";
import Switch from "./Switch";
import { uid } from "@/lib/storage";
import type { Activity } from "@/lib/types";

interface Props {
  open: boolean;
  activity: Activity | null;
  onClose: () => void;
  onSave: (activity: Activity) => void;
}

const today = () => new Date().toISOString().slice(0, 10);

export default function ActivityForm({ open, activity, onClose, onSave }: Props) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [cover, setCover] = useState("");
  const [scannerEnabled, setScannerEnabled] = useState(true);
  const [focusWatch, setFocusWatch] = useState(true);

  useEffect(() => {
    if (!open) return;
    setName(activity?.name ?? "");
    setDate(activity?.date ?? today());
    setNote(activity?.note ?? "");
    setCover(activity?.cover ?? "");
    setScannerEnabled(activity?.scannerEnabled !== false);
    setFocusWatch(activity?.focusWatch !== false);
  }, [open, activity]);

  const canSave = name.trim().length > 0;

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: activity?.id ?? uid(),
      name: name.trim(),
      date,
      note: note.trim() || undefined,
      cover: cover || undefined,
      scannerEnabled,
      focusWatch,
      // 改商品/价格不该顺手把休息或已结束状态清掉，原样带过去
      paused: activity?.paused,
      ended: activity?.ended,
      // 货物与价格只在货架管理里动，这里原样带回去
      products: activity?.products ?? [],
      createdAt: activity?.createdAt ?? new Date().toISOString(),
      // 列表的置顶位靠这个时间戳，改设置不该把它清掉
      lastUsedAt: activity?.lastUsedAt,
      // 分类是在货架管理里建的，活动设置保存也不该把它们抹了
      categories: activity?.categories ?? [],
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title={activity ? "活动设置" : "新建活动"}
      subtitle="货物、价格与分类在「货架管理」里修改"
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

      <div style={{ marginTop: 16 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 8 }}>
          活动头图
        </div>
        <CoverField value={cover} name={name} onChange={setCover} />
      </div>

      <div className="grid gap-2" style={{ marginTop: 16 }}>
        <Switch
          checked={scannerEnabled}
          onChange={setScannerEnabled}
          icon={ScanLine}
          label="扫码枪模式"
          hint={
            scannerEnabled
              ? "扫到匹配条码自动加入购物车"
              : "关闭后扫码枪与手输条码都不加入购物车"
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
                ? "窗口失去焦点时整屏压暗"
                : "关闭后不再压暗"
          }
        />
      </div>
    </Dialog>
  );
}
