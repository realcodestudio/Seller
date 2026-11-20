"use client";

import { useEffect, useMemo, useRef } from "react";
import { isDesktop, invokeTauri } from "./desktop";
import type { Activity, CartLine } from "./types";

export const DISPLAY_PORT_DEFAULT = 8786;
/** 端口被人占了只在这几个里换，避免手打出一个用不了的 */
export const DISPLAY_PORTS = [DISPLAY_PORT_DEFAULT, 8080, 9090];

/** 地址取自本机网卡：热点、店内 Wi-Fi、有线各有各的网段，不能假定网关是哪个 */
export const displayUrl = (host: string, port: number): string =>
  `http://${host}:${port}/display`;

export interface DisplayLine {
  name: string;
  price: number;
  qty: number;
  once?: boolean;
  listPrice?: number;
}

/** 刚成交那一笔：顾客屏靠 key 认出新单，放一次彩带 */
export interface SaleMark {
  key: string;
  total: number;
  count: number;
}

/** 整单优惠：顾客屏要把原价划掉、按减完的数显示 */
export interface DisplayDiscount {
  label: string;
  /** 优惠前的原价合计 */
  base: number;
  /** 减掉的金额 */
  off: number;
}

/** 推给平板的内容：只有顾客看得见的部分，成本、单号、账目一律不出这台机器 */
export interface DisplaySnapshot {
  activity: string;
  date: string;
  status: "open" | "paused" | "ended";
  count: number;
  total: number;
  lines: DisplayLine[];
  sale?: SaleMark;
  disc?: DisplayDiscount;
}

export interface DisplayStatus {
  running: boolean;
  port: number;
  version: number;
  /** 平板最后一次来取数据的时刻（Unix 毫秒），0 表示从没来过 */
  lastPoll: number;
  /** 最近来取过数据的那台设备的地址：和网卡列表里某一行对上，就说明该输那一行 */
  lastAddr: string;
}

export function buildSnapshot(
  activity: Activity,
  cart: CartLine[],
  sale?: SaleMark | null,
  disc?: DisplayDiscount | null,
): DisplaySnapshot {
  const base = cart.reduce((sum, l) => sum + l.price * l.qty, 0);
  return {
    activity: activity.name,
    date: activity.date,
    status: activity.ended ? "ended" : activity.paused ? "paused" : "open",
    count: cart.reduce((sum, l) => sum + l.qty, 0),
    total: disc ? Math.round(Math.max(0, base - disc.off) * 100) / 100 : base,
    lines: cart.map((l) => ({
      name: l.name,
      price: l.price,
      qty: l.qty,
      once: l.once,
      listPrice: l.listPrice,
    })),
    ...(sale ? { sale } : {}),
    ...(disc ? { disc } : {}),
  };
}

export async function startDisplayServer(port: number): Promise<void> {
  await invokeTauri("display_start", { port });
}

export async function stopDisplayServer(): Promise<void> {
  await invokeTauri("display_stop");
}

export async function pushDisplaySnapshot(snapshot: string): Promise<void> {
  await invokeTauri("display_update", { snapshot });
}

/** 宣传图整套替换：走 /promo 一条独立通道，不跟着购物车一遍遍重传 */
export async function pushDisplayPromos(images: string[]): Promise<void> {
  await invokeTauri("display_promos", { images });
}

/** 网页版没有局域网服务，读状态就当没连上平板 */
export async function readDisplayStatus(): Promise<DisplayStatus | null> {
  if (!isDesktop()) return null;
  try {
    return (await invokeTauri("display_status")) as DisplayStatus;
  } catch {
    return null;
  }
}

/** 这台电脑各张网卡上的 IPv4，给平板当地址用；网页版拿不到，交空数组让界面自己说 */
export async function readDisplayAddresses(): Promise<string[]> {
  if (!isDesktop()) return [];
  try {
    const raw = await invokeTauri("display_addresses");
    return Array.isArray(raw) ? raw.filter((ip): ip is string => typeof ip === "string") : [];
  } catch {
    return [];
  }
}

/** 没有宣传图时共用同一个空数组，免得每轮渲染都当成「素材换了」重推一遍 */
const NO_PROMOS: string[] = [];

/**
 * 双屏模式的两条线：开关一开就把局域网服务拉起来，购物车一变就把快照推进 Rust 内存。
 * 写数据的仍然只有收银机，平板只是念这份快照，掉线不影响售货。
 */
export function useCustomerDisplay(
  activityId: string,
  activity: Activity | undefined,
  cart: CartLine[],
  sale: SaleMark | null,
  disc: DisplayDiscount | null,
  port: number,
  enabled: boolean,
  onError?: (message: string) => void,
) {
  const snapshot = useMemo(
    () => (enabled && activity ? JSON.stringify(buildSnapshot(activity, cart, sale, disc)) : ""),
    [enabled, activity, cart, sale, disc],
  );
  const promos = activity?.promos ?? NO_PROMOS;
  // 报错文案跟着渲染更新，但不参与依赖，免得每次改提示都把服务重启一遍
  const report = useRef(onError);
  report.current = onError;

  useEffect(() => {
    if (!enabled || !isDesktop()) return;
    let alive = true;
    void startDisplayServer(port).catch((error: unknown) => {
      if (alive) {
        report.current?.(
          error instanceof Error ? error.message : "顾客屏服务没能启动",
        );
      }
    });
    return () => {
      alive = false;
      void stopDisplayServer().catch(() => {});
    };
  }, [enabled, port, activityId]);

  useEffect(() => {
    if (!enabled || !isDesktop() || !snapshot) return;
    void pushDisplaySnapshot(snapshot).catch(() => {});
  }, [enabled, snapshot]);

  // 宣传图只在整套内容变化时推一次，跟购物车的重推完全分开
  useEffect(() => {
    if (!enabled || !isDesktop()) return;
    void pushDisplayPromos(promos.filter(Boolean)).catch((error: unknown) => {
      report.current?.(
        error instanceof Error ? error.message : "宣传图未能推送到顾客屏",
      );
    });
  }, [enabled, promos]);
}
