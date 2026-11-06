"use client";

import { usePersistentState } from "./storage";
import { SEED_ACTIVITIES } from "./seed-activities";
import type { Activity, CartLine, SaleRecord } from "./types";

export const activitiesKey = "sellers:activities";
export const recordsKey = "sellers:records";
export const cartKey = (activityId: string) => `sellers:cart:${activityId}`;

const isEmbedded = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("data:image");

const hasEmbeddedImage = (node: unknown): boolean => {
  if (Array.isArray(node)) return node.some(hasEmbeddedImage);
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).some(
      ([key, value]) => (key === "image" && isEmbedded(value)) || hasEmbeddedImage(value),
    );
  }
  return false;
};

/** 递归把内嵌图片换成空串：货架图会退回按名称生成的占位图，账目数据一个不少 */
function stripImages<T>(node: unknown): T {
  if (Array.isArray(node)) return node.map((item) => stripImages(item)) as T;
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      out[key] = key === "image" && isEmbedded(value) ? "" : stripImages(value);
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
  const target = activities
    .filter((a) => a.products.some((p) => isEmbedded(p.image)))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!target) return shrinkEmbedded(activities);
  return activities.map((a) =>
    a.id === target.id
      ? { ...a, products: a.products.map((p) => (isEmbedded(p.image) ? { ...p, image: "" } : p)) }
      : a,
  );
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

/** 列表页要导别的活动的购物车快照，只能直读 localStorage */
export function readCartSnapshot(activityId: string): CartLine[] {
  try {
    const raw = window.localStorage.getItem(cartKey(activityId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CartLine[]) : [];
  } catch {
    return [];
  }
}
