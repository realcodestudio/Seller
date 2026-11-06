"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type StorageWarning = (message: string) => void;
const storageWarnings = new Set<StorageWarning>();

/** 本地存储写入失败（多为图片 data URL 撑满配额）时的全局提示 */
export function onStorageWarning(fn: StorageWarning) {
  storageWarnings.add(fn);
  return () => {
    storageWarnings.delete(fn);
  };
}

const warn = (message: string) => storageWarnings.forEach((fn) => fn(message));

export type SaveStatus = "saved" | "failed";

const saveStates = new Map<string, SaveStatus>();
const pending = new Map<string, unknown>();
const shrinkers = new Map<string, (value: never) => unknown>();
const listeners = new Map<string, Set<(value: unknown) => void>>();
const stateListeners = new Set<() => void>();
let lastStatus: SaveStatus = "saved";

function setStatus(key: string, status: SaveStatus) {
  if (saveStates.get(key) === status) return;
  saveStates.set(key, status);
  stateListeners.forEach((fn) => fn());
}

/** 全局最坏状态：任何一个键没落盘就报 failed，界面据此亮红 */
export function saveStatus(key?: string): SaveStatus {
  if (key) return saveStates.get(key) === "failed" ? "failed" : "saved";
  for (const status of saveStates.values()) if (status === "failed") return "failed";
  return "saved";
}

/** 刚才那一次写入的结果，结账用它决定要不要清购物车 */
export const lastWriteStatus = () => lastStatus;

export function onSaveState(fn: () => void) {
  stateListeners.add(fn);
  return () => {
    stateListeners.delete(fn);
  };
}

const MAX_ATTEMPTS = 12;

/**
 * 同步落盘：调用即写 localStorage，不靠渲染后的副作用。
 * 配额满时用 shrink 逐级瘦身（去图片）再试，成功就用瘦身后的值继续。
 */
function persist<T>(key: string, value: T, shrink?: (value: T) => T | null): T {
  let current: T = value;
  if (shrink) shrinkers.set(key, shrink as (value: never) => unknown);
  pending.set(key, current);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const text = JSON.stringify(current);
    try {
      window.localStorage.setItem(key, text);
      pending.set(key, current);
      lastStatus = "saved";
      setStatus(key, "saved");
      if (attempt > 0) {
        warn("本机存储已满，系统自动清掉部分商品图才存下这条记录。图片可在活动设置里重新选。");
      }
      return current;
    } catch {
      const next = shrink?.(current);
      if (!next) {
        lastStatus = "failed";
        setStatus(key, "failed");
        pending.set(key, value);
        warn("本机存储写入失败，刚才的改动没能保存！请导出预设、删掉旧活动腾出空间，再点右上角的保存状态重试。");
        return value;
      }
      current = next;
    }
  }

  lastStatus = "failed";
  setStatus(key, "failed");
  pending.set(key, value);
  return value;
}

/** 把之前没写进去的键再试一遍（清出空间后点一下就能补齐） */
export function retrySaves(): boolean {
  let allOk = true;
  for (const [key, value] of [...pending]) {
    persist(key, value as never, shrinkers.get(key) as never);
    if (saveStatus(key) === "failed") allOk = false;
  }
  if (allOk) warn("已全部补写进本机存储");
  return allOk;
}

/** 没挂载 hook 的地方（如导入预设时写别场活动的购物车）直接落盘 */
export function writeSnapshot<T>(key: string, value: T, shrink?: (value: T) => T | null): SaveStatus {
  persist(key, value, shrink);
  return saveStatus(key);
}

function readFromStorage<T>(key: string, initial: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return initial;
    return JSON.parse(raw) as T;
  } catch {
    return initial;
  }
}

let storageWatched = false;
function watchStorage() {
  if (storageWatched || typeof window === "undefined") return;
  storageWatched = true;
  window.addEventListener("storage", (event) => {
    if (!event.key) return;
    const group = listeners.get(event.key);
    if (!group) return;
    if (event.newValue === null) return;
    try {
      const value: unknown = JSON.parse(event.newValue);
      setStatus(event.key, "saved");
      if (pending.has(event.key)) pending.set(event.key, value);
      group.forEach((fn) => fn(value));
    } catch {
      /* 忽略别的标签页写坏的键 */
    }
  });
}

/**
 * 与 localStorage 同步的状态。
 * 写入是同步的（点下「结账」那一刻记录已经在磁盘上），读取会跟随其他标签页的改动，
 * 避免两个页面各写各的、后写的把先写的记录冲掉。
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  options?: { shrink?: (value: T) => T | null },
) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const current = useRef<T>(initial);
  const shrink = options?.shrink;

  const write = useCallback(
    (next: T) => {
      const saved = persist(key, next, shrink);
      current.current = saved;
      setValue(saved);
    },
    [key, shrink],
  );

  const update = useCallback(
    (patch: T | ((prev: T) => T)) => {
      write(typeof patch === "function" ? (patch as (prev: T) => T)(current.current) : patch);
    },
    [write],
  );

  useEffect(() => {
    const loaded = readFromStorage(key, initial);
    current.current = loaded;
    setValue(loaded);
    setReady(true);

    const apply = (incoming: unknown) => {
      current.current = incoming as T;
      setValue(incoming as T);
    };
    const group = listeners.get(key) ?? new Set();
    group.add(apply);
    listeners.set(key, group);
    watchStorage();

    return () => {
      group.delete(apply);
    };
    // initial 只在首次挂载用一次，之后由磁盘值接管
  }, [key]);

  return [value, update, ready] as const;
}

export function yuan(amount: number): string {
  return `¥${amount.toFixed(2)}`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function uid(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
