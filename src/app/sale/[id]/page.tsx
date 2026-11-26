"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChartColumn,
  Coffee,
  DoorClosed,
  DoorOpen,
  Flag,
  LockOpen,
  MonitorSmartphone,
  ScanLine,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import LoadingScreen from "@/components/LoadingScreen";
import ActivityForm from "@/components/ActivityForm";
import BreakScreen from "@/components/BreakScreen";
import CartPanel from "@/components/CartPanel";
import CashDialog from "@/components/CashDialog";
import Dialog from "@/components/Dialog";
import DiscountDialog from "@/components/DiscountDialog";
import DualScreenDialog from "@/components/DualScreenDialog";
import FocusVeil from "@/components/FocusVeil";
import ProductPanel from "@/components/ProductPanel";
import RecordPanel from "@/components/RecordPanel";
import SaveChip from "@/components/SaveChip";
import ShelfManagerDialog from "@/components/ShelfManagerDialog";
import Tile from "@/components/Tile";
import Toast, { type ToastState } from "@/components/Toast";
import { downloadRecordsXlsx } from "@/lib/export-xlsx";
import { useCustomerDisplay, type SaleMark } from "@/lib/display";
import { discountOf, priceCart } from "@/lib/discount";
import { flyToCart } from "@/lib/fly-to-cart";
import { useOpenTransition, useOpeningHold } from "@/lib/open-transition";
import { useAppSettings } from "@/lib/settings";
import { useActivities, useCart, useRecords } from "@/lib/store";
import { useBarcodeScanner } from "@/lib/use-scanner";
import { productImage } from "@/lib/product-image";
import { freeQty, inCartQty, soldCounts, stockView } from "@/lib/stock";
import {
  onStorageWarning,
  priceLabel,
  uid,
  usePersistentState,
  yuan,
} from "@/lib/storage";
import {
  PAYMENT_LABELS,
  type Activity,
  type DiscountRule,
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
  /** 从活动卡片开灯放大地进来，加载屏先停一会再放内容 */
  const pageRef = useOpenTransition<HTMLDivElement>();
  const held = useOpeningHold();

  const [activities, setActivities, activitiesReady] = useActivities();
  const [allRecords, setRecords] = useRecords();
  const [cart, setCart, cartReady] = useCart(activityId);
  const [payment, setPayment] = usePersistentState<PaymentMethod>(
    "sellers:payment",
    "wechat",
  );
  const [note, setNote] = useState("");
  /** 弹窗里带来源前缀的说明，跟手填备注分开存，结账才拼一条 */
  const [autoNote, setAutoNote] = useState("");
  const checkingOut = useRef(false);
  /** 最近成交的那一笔，只用来让顾客屏认出「又收了一单」放彩带 */
  const [saleMark, setSaleMark] = useState<SaleMark | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditMode, setAuditMode] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(false);
  /** 货架管理开着时，扫到的条码不加入购物车，改成把那一行货物定位出来 */
  const [shelfReveal, setShelfReveal] = useState<{ code: string; at: number } | null>(
    null,
  );
  const [dualOpen, setDualOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  /** 整单优惠的规则只跟着当前这一单走 */
  const [discRule, setDiscRule] = useState<DiscountRule | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  /** 记录区的收起状态留到下次开机：卖货时货架比记录常用 */
  const [recordsCollapsed, setRecordsCollapsed] = usePersistentState<boolean>(
    "sellers:recordsCollapsed",
    false,
  );
  const { settings } = useAppSettings();

  const activity = activities.find((a) => a.id === activityId);
  const ended = activity?.ended === true;
  const paused = !ended && activity?.paused === true;
  const blockReason = ended ? "本场已结束，不再收单" : "休息中，不再收单";

  const records = useMemo(
    () => allRecords.filter((r) => r.activityId === activityId),
    [allRecords, activityId],
  );
  const revenue = useMemo(() => records.reduce((sum, r) => sum + r.total, 0), [records]);
  /** 已售件数只从现存记录算：结账自动扣，删记录自动回补，不用另存一份数 */
  const sold = useMemo(() => soldCounts(records), [records]);
  const cartTotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.price * l.qty, 0),
    [cart],
  );
  /** 车一空规则就歇着，别把上一单的折扣带给下一位 */
  const activeRule = cart.length > 0 ? discRule : null;
  const pricing = useMemo(() => priceCart(cartTotal, activeRule), [cartTotal, activeRule]);
  /** 顾客屏只报减完的数，原价划一条线 */
  const displayDisc = useMemo(
    () =>
      pricing.off > 0
        ? { label: pricing.label, base: pricing.base, off: pricing.off }
        : null,
    [pricing],
  );
  /** 各处填的说明都并进这同一段，同一条不重复写 */
  const appendNote = (text: string) =>
    setAutoNote((prev) =>
      prev.includes(text) ? prev : [prev, text].filter(Boolean).join("；"),
    );
  const applyDiscount = (rule: DiscountRule | null, reason: string) => {
    setDiscRule(rule);
    if (rule && reason) appendNote(`本单合计优惠理由：${reason}`);
  };
  /** 屏保的「已过多久」要有参照：本场最早一笔成交，还没有成交就用活动创建时间 */
  const startedAt = useMemo(() => {
    const stamp = records.length ? records[records.length - 1].time : activity?.createdAt;
    const parsed = stamp ? Date.parse(stamp) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  }, [activity, records]);

  const notify = useCallback((text: string, tone: ToastState["tone"] = "ok") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => onStorageWarning((text) => setToast({ text, tone: "warn" })), []);

  // 双屏模式：服务跟着开关走，购物车每变一次就推一份只读快照给平板
  useCustomerDisplay(
    activityId,
    activity,
    cart,
    saleMark,
    displayDisc,
    settings.dualPort,
    settings.dualScreen,
    (text) => notify(text, "warn"),
  );

  /** 录过进货数的货物才拦：售罄、或者剩下的都已经压在车里 */
  const blockByStock = useCallback(
    (product: Product): boolean => {
      const view = stockView(product, sold[product.id] ?? 0);
      if (!view.tracked) return false;
      if (view.soldOut) {
        notify(`「${product.name}」已售罄`, "warn");
        return true;
      }
      if (freeQty(view.left, inCartQty(cart, product.id)) < 1) {
        notify(`「${product.name}」结存 ${view.left} 件，已全部在购物车里`, "warn");
        return true;
      }
      return false;
    },
    [cart, notify, sold],
  );

  const addToCart = useCallback(
    (product: Product) => {
      if (ended || paused) {
        notify(blockReason, "warn");
        return;
      }
      if (blockByStock(product)) return;
      flyToCart(
        [...document.querySelectorAll<HTMLElement>(".goods")].find(
          (el) => el.dataset.flipId === product.id,
        ) ?? null,
        document.querySelector("[data-cart-target]"),
      );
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
    [blockByStock, blockReason, ended, notify, paused, setCart],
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
      if (shelfOpen) {
        setShelfReveal({ code, at: Date.now() });
        return;
      }
      if (ended || paused) {
        notify(blockReason, "warn");
        return;
      }
      const target = activity?.products.find(
        (p) => (p.barcode ?? "").trim().toLowerCase() === code,
      );
      if (!target) return;
      addToCart(target);
      notify(`扫码加入 ${target.name} · ${priceLabel(target.price)}`);
    },
    [activity, addToCart, blockReason, ended, notify, paused, shelfOpen],
  );

  const handleBlockedScan = useCallback(() => {
    notify("扫码枪模式已关闭，条码不会加入购物车", "warn");
  }, [notify]);

  const scanBuffer = useBarcodeScanner(
    activity?.scannerEnabled !== false,
    scanCodes,
    handleScan,
    handleBlockedScan,
  );

  const changeQty = useCallback(
    (productId: string, delta: number) => {
      if (delta > 0) {
        const product = activity?.products.find((p) => p.id === productId);
        if (product && blockByStock(product)) return;
      }
      setCart((prev) =>
        prev
          .map((l) => (l.productId === productId ? { ...l, qty: l.qty + delta } : l))
          .filter((l) => l.qty > 0),
      );
    },
    [activity, blockByStock, setCart],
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
      notify(`已更新「${next.name}」，现价 ${priceLabel(next.price)}`);
    },
    [activity, notify, setActivities, setCart],
  );

  /** 货架旁直接补货：条码撞车会让扫码认不出是哪件，所以先挡下来 */
  const addProduct = useCallback(
    (next: Product) => {
      if (!activity) return;
      const code = next.barcode?.trim().toLowerCase();
      const clash = code
        ? activity.products.find((p) => (p.barcode ?? "").trim().toLowerCase() === code)
        : undefined;
      if (clash) {
        notify(`条码 ${next.barcode} 已属于「${clash.name}」`, "warn");
        return;
      }
      setActivities((prev) =>
        prev.map((a) => (a.id === activity.id ? { ...a, products: [...a.products, next] } : a)),
      );
      notify(`已上架「${next.name}」，现价 ${priceLabel(next.price)}`);
    },
    [activity, notify, setActivities],
  );

  /** 抄别的活动的货：只落勾选的那些。条码撞车的会让孩子扫码认不出，所以跳过；分类是本场独有的，一律落回未分类 */
  const copyProducts = useCallback(
    (source: Activity, picked: Product[]) => {
      if (!activity || picked.length === 0) return;
      const taken = new Set(
        activity.products
          .map((p) => (p.barcode ?? "").trim().toLowerCase())
          .filter(Boolean),
      );
      const copied: Product[] = [];
      let skipped = 0;
      for (const p of picked) {
        const code = (p.barcode ?? "").trim().toLowerCase();
        if (code && taken.has(code)) {
          skipped += 1;
          continue;
        }
        if (code) taken.add(code);
        // 进货数是那一场进的货，复制过来得重新录
        copied.push({ ...p, id: uid(), categoryId: undefined, stock: undefined });
      }
      if (copied.length === 0) {
        notify(`「${source.name}」的条码全部重复，未能复制`, "warn");
        return;
      }
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id ? { ...a, products: [...a.products, ...copied] } : a,
        ),
      );
      notify(
        `已从「${source.name}」复制 ${copied.length} 件货物` +
          (skipped ? `，${skipped} 件条码重复未复制` : ""),
      );
    },
    [activity, notify, setActivities],
  );

  const addOnce = useCallback(
    (product: Product, price: number) => {
      if (blockByStock(product)) return;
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
      notify(`已按单次价 ${yuan(price)} 加入购物车`);
    },
    [blockByStock, notify, setCart],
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
      notify(`已删除「${target.name}」，购物车同步移除`, "warn");
    },
    [activity, notify, setActivities, setCart],
  );

  /** 分类只在所属活动的货架顶部出现，建完就能在货架管理里归类 */
  const addCategory = useCallback(
    (name: string) => {
      if (!activity) return;
      const category = { id: uid(), name };
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id
            ? { ...a, categories: [...(a.categories ?? []), category] }
            : a,
        ),
      );
      notify(`已新建分类「${name}」`);
    },
    [activity, notify, setActivities],
  );

  const renameCategory = useCallback(
    (id: string, name: string) => {
      if (!activity) return;
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id
            ? {
                ...a,
                categories: (a.categories ?? []).map((c) => (c.id === id ? { ...c, name } : c)),
              }
            : a,
        ),
      );
      notify(`分类已改名为「${name}」`);
    },
    [activity, notify, setActivities],
  );

  const deleteCategory = useCallback(
    (id: string) => {
      if (!activity) return;
      const name = activity.categories?.find((c) => c.id === id)?.name ?? "分类";
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activity.id
            ? {
                ...a,
                categories: (a.categories ?? []).filter((c) => c.id !== id),
                // 页签没了，里面的货退回未分类，不能跟着一起消失
                products: a.products.map((p) =>
                  p.categoryId === id ? { ...p, categoryId: undefined } : p,
                ),
              }
            : a,
        ),
      );
      notify(`已删除分类「${name}」，里面的货物退回未分类`, "warn");
    },
    [activity, notify, setActivities],
  );

  const clearCart = useCallback(() => {
    if (cart.length === 0) return;
    setCart([]);
    notify("已清空购物车", "warn");
  }, [cart.length, notify, setCart]);

  const checkout = useCallback(
    async (cash?: { given: number }) => {
      if (checkingOut.current) return;
      if (ended || paused) {
        notify(blockReason, "warn");
        return;
      }
      if (cart.length === 0) {
        notify("购物车是空的", "warn");
        return;
      }
      if (!activity) {
        notify("活动不存在", "warn");
        return;
      }
      const total = pricing.due;
      const count = cart.reduce((sum, l) => sum + l.qty, 0);
      const change = cash ? Math.round((cash.given - total) * 100) / 100 : 0;
      /** 手填的那段算「本单备注」，弹窗拼出来的已经自带来源前缀 */
      const memo = [
        note.trim() ? `本单备注：${note.trim()}` : "",
        autoNote,
      ]
        .filter(Boolean)
        .join("；");
      const record: SaleRecord = {
        id: uid(),
        activityId,
        time: new Date().toISOString(),
        lines: cart.map((l) => ({ ...l, image: "" })),
        count,
        total,
        payment,
        orderNo: autoOrderNo(),
        note: memo || undefined,
        cash: cash ? { given: cash.given, change } : undefined,
        disc: discountOf(pricing),
      };
      checkingOut.current = true;
      try {
        const status = await setRecords((prev) => [record, ...prev]);
        // 落盘失败就整笔撤销：购物车保留，内存里也不留这条，免得重试时记成两笔
        if (status === "failed") {
          await setRecords((prev) => prev.filter((r) => r.id !== record.id));
          notify(
            `「${record.orderNo}」没能写入本机存储，购物车已保留`,
            "warn",
          );
          return;
        }
        await setCart([]);
        setNote("");
        setAutoNote("");
        setCashOpen(false);
        setDiscRule(null);
        // 顾客屏靠这个标记认单，所以每次成交都得换个新 id
        setSaleMark({ key: record.id, total, count });
        notify(
          `结账成功 ${yuan(total)} · ${PAYMENT_LABELS[payment]}${
            record.disc ? ` · ${record.disc.label} 减${yuan(record.disc.off)}` : ""
          }${cash && change > 0 ? ` · 找零 ${yuan(change)}` : ""} · ${record.orderNo}`,
        );
      } finally {
        checkingOut.current = false;
      }
    },
    [
      activity,
      activityId,
      blockReason,
      cart,
      checkingOut,
      ended,
      note,
      autoNote,
      notify,
      paused,
      payment,
      pricing,
      setCart,
      setRecords,
    ],
  );

  /** 现金先弹收款框算找零，其它异常仍交给 checkout 自己提示 */
  const requestCheckout = useCallback(() => {
    if (payment === "cash" && cart.length > 0 && !ended && !paused) {
      setCashOpen(true);
      return;
    }
    void checkout();
  }, [cart.length, checkout, ended, paused, payment]);

  const deleteRecord = useCallback(
    (id: string) => {
      setRecords((prev) => prev.filter((r) => r.id !== id));
      notify("已删除该条售出记录", "warn");
    },
    [notify, setRecords],
  );

  /** 审计改动（支付单号、核对结果）也要落盘，写失败必须说出来 */
  const updateRecord = useCallback(
    async (id: string, changes: Partial<SaleRecord>) => {
      const status = await setRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...changes } : r)),
      );
      if (status === "failed")
        notify("这笔记录的改动没能写入本机存储", "warn");
    },
    [notify, setRecords],
  );

  const exportSheet = useCallback(async () => {
    if (records.length === 0) {
      notify("还没有售出记录", "warn");
      return;
    }
    const file = await downloadRecordsXlsx(activity, records);
    notify(file ? `已导出 ${records.length} 条记录` : "已取消导出");
  }, [activity, notify, records]);

  const saveActivity = (next: Activity) => {
    setActivities((prev) => {
      const exists = prev.some((a) => a.id === next.id);
      return exists ? prev.map((a) => (a.id === next.id ? next : a)) : [next, ...prev];
    });
    setFormOpen(false);
    notify("活动设置已更新");
  };

  /** 营业状态要落盘：写失败时不能只改界面，否则刷新一下又回到旧状态 */
  const setPhase = async (
    next: Pick<Activity, "paused" | "ended">,
    message: string,
  ): Promise<boolean> => {
    if (!activity) return false;
    const status = await setActivities((prev) =>
      prev.map((a) => (a.id === activity.id ? { ...a, ...next } : a)),
    );
    if (status === "failed") {
      notify("营业状态没能写入本机存储", "warn");
      return false;
    }
    notify(message);
    return true;
  };

  /** 宣传图整套替换：这些是几十 MB 级的内嵌图，写不进本机存储要说一声 */
  const savePromos = useCallback(
    async (next: string[]) => {
      const status = await setActivities((prev) =>
        prev.map((a) => (a.id === activityId ? { ...a, promos: next } : a)),
      );
      if (status === "failed") {
        notify("宣传图过大，没能写入本机存储", "warn");
        return;
      }
      notify(`已存 ${next.length} 张宣传图`);
    },
    [activityId, notify, setActivities],
  );

  if (!activitiesReady || !cartReady || held) {
    return <LoadingScreen ref={pageRef} />;
  }

  if (!activity) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="card" style={{ padding: 40, alignItems: "center", gap: 16 }}>
          <div className="t-title">找不到这场活动</div>
          <div className="t-body">它可能已被删除。</div>
          <Link className="btn btn-filled" href="/">
            返回活动列表
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col" ref={pageRef}>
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
              {activity.note ? ` · ${activity.note}` : ""} · {activity.products.length} 件商品
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SaveChip />
          <span
            className="badge bar-chip"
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
                : "扫码枪待命"
            }
            style={{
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
            <ScanLine />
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
          {(paused || ended) && (
            <span
              className="badge bar-chip"
              aria-label={ended ? "本场活动已结束" : "休息中，暂停售货"}
              title={
                ended
                  ? "本场活动已结束，只能查看总结与导出"
                  : "休息中，加购与结账已暂停"
              }
              style={{
                background: ended
                  ? "var(--md-surface-container-highest)"
                  : "var(--md-tertiary-container)",
                color: ended ? "var(--md-outline)" : "var(--md-on-tertiary-container)",
              }}
            >
              {ended ? <Flag /> : <Coffee />}
            </span>
          )}
          <Tile
            icon={MonitorSmartphone}
            label="双屏模式"
            tone="tonal"
            iconOnly
            selected={settings.dualScreen}
            title="平板给顾客看当前这一单"
            onClick={() => setDualOpen(true)}
          />
          <Tile
            icon={Settings}
            label="活动设置"
            tone="tonal"
            onClick={() => setFormOpen(true)}
          />
          {ended ? (
            <>
              <Tile
                icon={ChartColumn}
                label="查看总结"
                tone="tonal"
                onClick={() => router.push(`/summary/${activity.id}`)}
              />
              <Tile
                icon={LockOpen}
                label="重新开放"
                tone="neutral"
                onClick={() =>
                  void setPhase({ ended: false, paused: false }, "已重新开放")
                }
              />
            </>
          ) : (
            <>
              {paused ? (
                <Tile
                  icon={DoorOpen}
                  label="恢复营业"
                  tone="primary"
                  onClick={() => void setPhase({ paused: false }, "已恢复营业")}
                />
              ) : (
                <Tile
                  icon={DoorClosed}
                  label="暂时闭店"
                  tone="neutral"
                  onClick={() => setCloseOpen(true)}
                />
              )}
              <Tile
                icon={Flag}
                label="结束活动"
                tone="danger"
                onClick={() => setEndOpen(true)}
              />
            </>
          )}
        </div>
      </header>

      <main
        className="grid flex-1 gap-4 p-4 min-h-0"
        style={{ gridTemplateColumns: "minmax(0, 2.1fr) minmax(320px, 1fr)" }}
      >
        <div className="flex min-h-0 flex-col gap-4">
          <ProductPanel
            products={activity.products}
            categories={activity.categories ?? []}
            cart={cart}
            sold={sold}
            onAdd={addToCart}
            onOpenManager={() => setShelfOpen(true)}
            onUpdateProduct={updateProduct}
            onDeleteProduct={deleteProduct}
            onAddOnce={addOnce}
            onNote={appendNote}
          />
          <RecordPanel
            records={records}
            activityName={activity.name}
            onDelete={deleteRecord}
            onExport={exportSheet}
            audit={auditMode}
            onUpdate={(id, changes) => void updateRecord(id, changes)}
            onToggleAudit={() => setAuditMode((prev) => !prev)}
            collapsed={recordsCollapsed}
            onToggleCollapsed={() => void setRecordsCollapsed((prev) => !prev)}
          />
        </div>
        <CartPanel
          cart={cart}
          payment={payment}
          note={note}
          onPaymentChange={setPayment}
          onNoteChange={setNote}
          autoNote={autoNote}
          onQty={changeQty}
          onRemove={removeLine}
          onClear={clearCart}
          onCheckout={requestCheckout}
          pricing={pricing}
          rule={activeRule}
          onDiscount={() => setDiscOpen(true)}
        />
      </main>

      <ActivityForm
        open={formOpen}
        activity={activity}
        onClose={() => setFormOpen(false)}
        onSave={saveActivity}
      />

      <Dialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        width={440}
        title="确认暂时闭店？"
        subtitle="暂停收单"
        footer={
          <>
            <button className="btn btn-text" onClick={() => setCloseOpen(false)}>
              取消
            </button>
            <button
              className="btn btn-filled"
              onClick={() => {
                setCloseOpen(false);
                void setPhase({ paused: true }, "已进入休息状态");
              }}
            >
              确认休息
            </button>
          </>
        }
      >
        <div className="muted">
          本场已成交 {records.length} 笔 · {yuan(revenue)}。
        </div>
        {cart.length > 0 && (
          <div
            style={{
              marginTop: 10,
              fontWeight: 700,
              color: "var(--md-error)",
            }}
          >
            购物车留着 {cart.reduce((s, l) => s + l.qty, 0)} 件未结账。
          </div>
        )}
      </Dialog>

      <Dialog
        open={endOpen}
        onClose={() => setEndOpen(false)}
        width={460}
        title="确认结束整场活动？"
        subtitle="不再收单"
        footer={
          <>
            <button className="btn btn-text" onClick={() => setEndOpen(false)}>
              取消
            </button>
            <button
              className="btn btn-filled"
              onClick={() => {
                setEndOpen(false);
                void (async () => {
                  const done = await setPhase(
                    { ended: true, paused: false },
                    `本场活动已结束 · ${records.length} 笔 · ${yuan(revenue)}`,
                  );
                  if (done) router.push(`/summary/${activity.id}`);
                })();
              }}
            >
              确认结束
            </button>
          </>
        }
      >
        <div className="muted">
          本场已成交 {records.length} 笔 · {yuan(revenue)}。
        </div>
        {cart.length > 0 && (
          <div
            style={{
              marginTop: 10,
              fontWeight: 700,
              color: "var(--md-error)",
            }}
          >
            购物车留着 {cart.reduce((s, l) => s + l.qty, 0)} 件未结账。
          </div>
        )}
      </Dialog>
      {paused && (
        <BreakScreen
          activityName={activity.name}
          startedAt={startedAt}
          onShelf={() => setShelfOpen(true)}
          onAudit={() => setAuditOpen(true)}
          onResume={() => void setPhase({ paused: false }, "已恢复营业")}
        />
      )}

      <Dialog
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        width={880}
        title="审计售出记录"
        subtitle={`${activity.name} · ${records.length} 笔 · 营业额 ${yuan(revenue)}`}
      >
        <div style={{ height: "calc(56vh / var(--ui-zoom))", display: "flex" }}>
          <RecordPanel
            records={records}
            activityName={activity.name}
            onDelete={deleteRecord}
            onExport={exportSheet}
            audit
            onUpdate={(id, changes) => void updateRecord(id, changes)}
          />
        </div>
      </Dialog>

      <CashDialog
        open={cashOpen}
        total={pricing.due}
        onClose={() => setCashOpen(false)}
        onConfirm={(given) => void checkout({ given })}
        onSkip={() => void checkout()}
      />

      <DiscountDialog
        open={discOpen}
        base={cartTotal}
        rule={discRule}
        onClose={() => setDiscOpen(false)}
        onApply={applyDiscount}
      />

      <ShelfManagerDialog
        open={shelfOpen}
        products={activity.products}
        categories={activity.categories ?? []}
        others={activities.filter((a) => a.id !== activity.id)}
        onClose={() => setShelfOpen(false)}
        onAddProduct={addProduct}
        onUpdateProduct={updateProduct}
        onDeleteProduct={deleteProduct}
        onAddCategory={addCategory}
        onRenameCategory={renameCategory}
        onDeleteCategory={deleteCategory}
        onCopyFrom={copyProducts}
        reveal={shelfReveal}
      />

      <DualScreenDialog
        open={dualOpen}
        promos={activity.promos ?? []}
        onPromos={(next) => void savePromos(next)}
        onNotify={notify}
        onClose={() => setDualOpen(false)}
      />

      <Toast toast={toast} />
      <FocusVeil
        enabled={!ended && !paused && activity.scannerEnabled !== false && activity.focusWatch !== false}
      />
    </div>
  );
}
