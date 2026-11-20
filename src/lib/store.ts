"use client";

import { kv } from "./kv";
import { usePersistentState } from "./storage";
import { SEED_ACTIVITIES } from "./seed-activities";
import type { Activity, CartLine, SaleRecord } from "./types";

export const activitiesKey = "sellers:activities";
export const recordsKey = "sellers:records";
export const cartKey = (activityId: string) => `sellers:cart:${activityId}`;

const isEmbedded = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("data:image");

/** 存内嵌 base64 的字段：货架图和活动头图，退回空串时都有各自的占位表现 */
const isImageKey = (key: string) => key === "image" || key === "cover";

const hasEmbeddedImage = (node: unknown): boolean => {
  if (isEmbedded(node)) return true;
  if (Array.isArray(node)) return node.some(hasEmbeddedImage);
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).some(
      ([key, value]) => (isImageKey(key) && isEmbedded(value)) || hasEmbeddedImage(value),
    );
  }
  return false;
};

/**
 * 递归把内嵌图片换成空串：货架图会退回按名称生成的占位图，账目数据一个不少。
 * 直接躺在数组里的图（宣传图那一套）整条丢掉，留个空串反而会被当成一张坏图播出去。
 */
function stripImages<T>(node: unknown): T {
  if (Array.isArray(node)) {
    return node.filter((item) => !isEmbedded(item)).map((item) => stripImages(item)) as T;
  }
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      out[key] = isImageKey(key) && isEmbedded(value) ? "" : stripImages(value);
    }
    return out as T;
  }
  return node as T;
}

export const shrinkEmbedded = <T>(value: T): T | null =>
  hasEmbeddedImage(value) ? stripImages<T>(value) : null;

/** 配额不够时从最早的那场活动开始清图，一次只清一场，尽量保住近期用的图 */
export function shrinkActivities(activities: Activity[]): Activity[] | null {
  if (!hasEmbeddedImage(activities)) return null;
  const hasOwnImages = (a: Activity) =>
    isEmbedded(a.cover) ||
    (a.promos?.length ?? 0) > 0 ||
    a.products.some((p) => isEmbedded(p.image));
  const target = activities.filter(hasOwnImages).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!target) return shrinkEmbedded(activities);
  return activities.map((a) => {
    if (a.id !== target.id) return a;
    // 宣传图一张一张丢：整套清空太狠，先保着还在播的那几张
    if (a.promos?.length) return { ...a, promos: a.promos.slice(0, -1) };
    return {
      ...a,
      cover: isEmbedded(a.cover) ? "" : a.cover,
      products: a.products.map((p) => (isEmbedded(p.image) ? { ...p, image: "" } : p)),
    };
  });
}

export function useActivities() {
  return usePersistentState<Activity[]>(activitiesKey, SEED_ACTIVITIES, {
    shrink: shrinkActivities,
  });
}

export function useRecords() {
  return usePersistentState<SaleRecord[]>(recordsKey, [], { shrink: shrinkEmbedded });
}

export function useCart(activityId: string) {
  return usePersistentState<CartLine[]>(cartKey(activityId), [], { shrink: shrinkEmbedded });
}

/** 列表页要导别的活动的购物车快照，只能直读存储层 */
export async function readCartSnapshot(activityId: string): Promise<CartLine[]> {
  try {
    const raw = await kv().read(cartKey(activityId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CartLine[]) : [];
  } catch {
    return [];
  }
}
