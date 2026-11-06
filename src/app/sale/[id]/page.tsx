"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, DoorClosed, ScanLine, Settings } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ActivityForm from "@/components/ActivityForm";
import CartPanel from "@/components/CartPanel";
import Dialog from "@/components/Dialog";
import FocusVeil from "@/components/FocusVeil";
import ProductPanel from "@/components/ProductPanel";
import RecordPanel from "@/components/RecordPanel";
import SaveChip from "@/components/SaveChip";
import Tile from "@/components/Tile";
import Toast, { type ToastState } from "@/components/Toast";
import { downloadRecordsXlsx } from "@/lib/export-xlsx";
import { useActivities, useCart, useRecords } from "@/lib/store";
import { useBarcodeScanner } from "@/lib/use-scanner";
import { productImage } from "@/lib/product-image";
import {
  lastWriteStatus,
  onStorageWarning,
  uid,
  usePersistentState,
  yuan,
} from "@/lib/storage";
import {
  PAYMENT_LABELS,
  type Activity,
  type PaymentMethod,
  type Product,
  type SaleRecord,
} from "@/lib/types";

function autoOrderNo(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `S${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(
    d.getHours(),
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export default function SaleScreen() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const activityId = params?.id ?? "";

  const [activities, setActivities] = useActivities();
  const [allRecords, setRecords] = useRecords();
  const [cart, setCart] = useCart(activityId);
  const [payment, setPayment] = usePersistentState<PaymentMethod>(
    "sellers:payment",
    "wechat",
  );
  const [note, setNote] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const activity = activities.find((a) => a.id === activityId);
  const records = useMemo(
    () => allRecords.filter((r) => r.activityId === activityId),
    [allRecords, activityId],
  );

  const notify = useCallback((text: string, tone: ToastState["tone"] = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => onStorageWarning((text) => setToast({ text, tone: "warn" })), []);

  const addToCart = useCallback(
    (product: Product) => {
      setCart((prev) => {
        const hit = prev.find((l) => l.productId === product.id);
        if (hit) {
          return prev.map((l) =>
            l.productId === product.id ? { ...l, qty: l.qty + 1 } : l,
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            price: product.price,
            image: productImage(product.name, product.image),
            qty: 1,
          },
        ];
      });
    },
    [setCart],
  );

  const scanCodes = useMemo(
    () =>
      (activity?.products ?? [])
        .map((p) => (p.barcode ?? "").trim().toLowerCase())
        .filter(Boolean),
    [activity],
  );

  const handleScan = useCallback(
    (code: string) => {
      const target = activity?.products.find(
        (p) => (p.barcode ?? "").trim().toLowerCase() === code,
      );
      if (!target) return;
      addToCart(target);
      notify(`扫码加入 ${target.name} · ${yuan(target.price)}`);
    },
    [activity, addToCart, notify],
  );

  const handleBlockedScan = useCallback(() => {
    notify("扫码枪模式已关闭，条码不会被识别：请在活动设置里打开", "warn");
  }, [notify]);

  const scanBuffer = useBarcodeScanner(
    activity?.scannerEnabled !== false,
    scanCodes,
    handleScan,
    handleBlockedScan,
  );

  const changeQty = useCallback(
    (productId: string, delta: number) => {
      setCart((prev) =>
        prev
          .map((l) => (l.productId === productId ? { ...l, qty: l.qty + delta } : l))
          .filter((l) => l.qty > 0),
      );
    },
    [setCart],
  );

  const removeLine = useCallback(
    (productId: string) => setCart((prev) => prev.filter((l) => l.productId !== productId)),
    [setCart],
  );

  const updateProduct = useCallback(
    (next: Product) => {
      if (!activity) return;
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id
            ? { ...a, products: a.products.map((p) => (p.id === next.id ? next : p)) }
            : a,
        ),
      );
      setCart((prev) =>
        prev.map((l) => {
          if (l.productId === next.id) {
            return {
              ...l,
              name: next.name,
              price: next.price,
              image: productImage(next.name, next.image),
            };
          }
          // 单次价那一行保留特殊价格，只同步名称与图片
          if (l.sourceId === next.id) {
            return { ...l, name: next.name, image: productImage(next.name, next.image) };
          }
          return l;
        }),
      );
      notify(`已更新「${next.name}」，现价 ${yuan(next.price)}`);
    },
    [activity, notify, setActivities, setCart],
  );

  const addOnce = useCallback(
    (product: Product, price: number) => {
      setCart((prev) => [
        ...prev,
        {
          productId: `${product.id}#once-${uid()}`,
          sourceId: product.id,
          name: product.name,
          price,
          image: productImage(product.name, product.image),
          qty: 1,
          once: true,
          listPrice: product.price,
        },
      ]);
      notify(
        `已按单次价 ${yuan(price)} 加入购物车，选择区原价 ${yuan(product.price)} 不变`,
      );
    },
    [notify, setCart],
  );

  const deleteProduct = useCallback(
    (target: Product) => {
      if (!activity) return;
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id
            ? { ...a, products: a.products.filter((p) => p.id !== target.id) }
            : a,
        ),
      );
      setCart((prev) =>
        prev.filter((l) => l.productId !== target.id && l.sourceId !== target.id),
      );
      notify(`已删除「${target.name}」，购物车中该商品同时移除`, "warn");
    },
    [activity, notify, setActivities, setCart],
  );

  const clearCart = useCallback(() => {
    if (cart.length === 0) return;
    setCart([]);
    notify("已清空购物车", "warn");
  }, [cart.length, notify, setCart]);

  const checkout = useCallback(() => {
    if (cart.length === 0) {
      notify("购物车为空，请先选择商品", "warn");
      return;
    }
    if (!activity) {
      notify("活动不存在，请返回列表", "warn");
      return;
    }
    const total = cart.reduce((sum, l) => sum + l.price * l.qty, 0);
    const count = cart.reduce((sum, l) => sum + l.qty, 0);
    const record: SaleRecord = {
      id: uid(),
      activityId,
      time: new Date().toISOString(),
      lines: cart.map((l) => ({ ...l, image: "" })),
      count,
      total,
      payment,
      orderNo: autoOrderNo(),
      note: note.trim() || undefined,
    };
    setRecords((prev) => [record, ...prev]);
    // 落盘失败就整笔撤销：购物车保留，内存里也不留这条，免得重试时记成两笔
    if (lastWriteStatus() === "failed") {
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
      notify(
        `「${record.orderNo}」没存进本机，购物车已保留。请先导出预设或删掉旧活动腾出空间，再按一次结账`,
        "warn",
      );
      return;
    }
    setCart([]);
    setNote("");
    notify(`结账成功 ${yuan(total)} · ${PAYMENT_LABELS[payment]} · ${record.orderNo}`);
  }, [activity, activityId, cart, note, notify, payment, setCart, setRecords]);

  const deleteRecord = useCallback(
    (id: string) => {
      setRecords((prev) => prev.filter((r) => r.id !== id));
      notify("已删除该条售出记录", "warn");
    },
    [notify, setRecords],
  );

  const exportSheet = useCallback(() => {
    if (records.length === 0) {
      notify("还没有售出记录可导出", "warn");
      return;
    }
    downloadRecordsXlsx(activity, records);
    notify(`已导出 ${records.length} 条记录`);
  }, [activity, notify, records]);

  const saveActivity = (next: Activity) => {
    setActivities((prev) => {
      const exists = prev.some((a) => a.id === next.id);
      return exists ? prev.map((a) => (a.id === next.id ? next : a)) : [next, ...prev];
    });
    setFormOpen(false);
    notify("活动商品与价格已更新");
  };

  if (!activity) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="card" style={{ padding: 40, alignItems: "center", gap: 16 }}>
          <div className="t-title">找不到这场活动</div>
          <div className="t-body">它可能已被删除，请重新选择一场活动。</div>
          <Link className="btn btn-filled" href="/">
            返回活动列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col">
      <header
        className="flex items-center justify-between"
        style={{
          padding: "12px 24px",
          background: "var(--md-surface)",
          borderBottom: "1px solid var(--md-outline-variant)",
        }}
      >
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="返回活动列表">
            <Tile icon={ArrowLeft} label="活动" tone="neutral" />
          </Link>
          <div>
            <div className="t-title">{activity.name}</div>
            <div className="muted">
              {activity.date}
              {activity.note ? ` · ${activity.note}` : ""} · {activity.products.length} 个商品
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SaveChip />
          <span
            className="badge"
            aria-label={
              activity.scannerEnabled === false
                ? "扫码枪已关闭"
                : scanBuffer
                  ? `正在接收条码 ${scanBuffer}`
                  : "扫码枪待命"
            }
            title={
              activity.scannerEnabled === false
                ? "扫码枪已关闭"
                : "全天候识别：字符流里出现货架条码就直接入购物车，无需回车"
            }
            style={{
              height: 40,
              minWidth: 40,
              padding: "0 12px",
              gap: 8,
              background: activity.scannerEnabled === false
                ? "var(--md-surface-container-highest)"
                : scanBuffer
                  ? "var(--md-tertiary-container)"
                  : "var(--md-success-container)",
              color: activity.scannerEnabled === false
                ? "var(--md-outline)"
                : scanBuffer
                  ? "var(--md-on-tertiary-container)"
                  : "var(--md-success)",
            }}
          >
            <ScanLine size={20} strokeWidth={2.4} />
            {/* 接收中的原始字符要在屏幕上可见，才知道扫码枪有没有在吐码 */}
            {scanBuffer && (
              <span
                style={{
                  whiteSpace: "nowrap",
                  fontSize: 15,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {scanBuffer.length > 16 ? "…" : ""}
                {scanBuffer.slice(-16)}
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            <span className="muted">购物车</span>
            <span className="badge">{cart.reduce((s, l) => s + l.qty, 0)}</span>
          </div>
          <Tile
            icon={Settings}
            label="活动设置"
            tone="tonal"
            onClick={() => setFormOpen(true)}
          />
          <Tile
            icon={DoorClosed}
            label="闭店"
            tone="danger"
            onClick={() => setCloseOpen(true)}
          />
        </div>
      </header>

      <main
        className="grid flex-1 gap-4 p-4 min-h-0"
        style={{ gridTemplateColumns: "minmax(0, 2.1fr) minmax(320px, 1fr)" }}
      >
        <div className="flex min-h-0 flex-col gap-4">
          <ProductPanel
            products={activity.products}
            cart={cart}
            onAdd={addToCart}
            onUpdateProduct={updateProduct}
            onDeleteProduct={deleteProduct}
            onAddOnce={addOnce}
          />
          <RecordPanel
            records={records}
            activityName={activity.name}
            onDelete={deleteRecord}
            onExport={exportSheet}
          />
        </div>
        <CartPanel
          cart={cart}
          payment={payment}
          note={note}
          onPaymentChange={setPayment}
          onNoteChange={setNote}
          onQty={changeQty}
          onRemove={removeLine}
          onClear={clearCart}
          onCheckout={checkout}
        />
      </main>

      <ActivityForm
        open={formOpen}
        activity={activity}
        others={activities.filter((a) => a.id !== activity.id)}
        onClose={() => setFormOpen(false)}
        onSave={saveActivity}
      />

      <Dialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        width={440}
        title="确认闭店？"
        subtitle="只生成本场活动总结，售出记录、商品和价格都不改动"
        footer={
          <>
            <button className="btn btn-text" onClick={() => setCloseOpen(false)}>
              取消
            </button>
            <button
              className="btn btn-filled"
              onClick={() => {
                setCloseOpen(false);
                router.push(`/summary/${activity.id}`);
              }}
            >
              确认闭店
            </button>
          </>
        }
      >
        <div className="muted">本场已成交 {records.length} 笔。</div>
        {cart.length > 0 && (
          <div
            style={{
              marginTop: 10,
              fontWeight: 700,
              color: "var(--md-error)",
            }}
          >
            购物车还有 {cart.reduce((s, l) => s + l.qty, 0)} 件未结账，闭店不会替你结账。
          </div>
        )}
      </Dialog>
      <Toast toast={toast} />
      <FocusVeil
        enabled={activity.scannerEnabled !== false && activity.focusWatch !== false}
      />
    </div>
  );
}
