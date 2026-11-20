"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { kv } from "./kv";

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
/** 同一个键的写按顺序排队，避免两次改动互相盖掉 */
const writeQueues = new Map<string, Promise<unknown>>();
/** 每个键的写序号，用来判断读回来的旧值是不是已经被新的改动盖过 */
const writeSeq = new Map<string, number>();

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

export function onSaveState(fn: () => void) {
  stateListeners.add(fn);
  return () => {
    stateListeners.delete(fn);
  };
}

const MAX_ATTEMPTS = 12;

interface PersistResult<T> {
  status: SaveStatus;
  /** 真正写进去的内容：配额不够时会比传入的值少几张图 */
  value: T;
}

/** 同一个键的写排队，前一次没落盘后一次就先别动 */
function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  writeQueues.set(
    key,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}

/**
 * 落盘：写不进去就报错，配额满时用 shrink 逐级瘦身（去图片）再试。
 * 浏览器写 localStorage，桌面版写本机文件。
 */
async function persist<T>(
  key: string,
  value: T,
  shrink?: (value: T) => T | null,
): Promise<PersistResult<T>> {
  let current: T = value;
  if (shrink) shrinkers.set(key, shrink as (value: never) => unknown);
  pending.set(key, current);

  return enqueue(key, async () => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const text = JSON.stringify(current);
      try {
        await kv().write(key, text);
        pending.set(key, current);
        setStatus(key, "saved");
        if (attempt > 0) {
          warn("本机存储已满，已自动清掉部分商品图后存下记录，图片需重新选择");
        }
        return { status: "saved", value: current };
      } catch {
        const next = kv().quotaLimited ? shrink?.(current) : null;
        if (!next) {
          setStatus(key, "failed");
          pending.set(key, value);
          warn(
            "本机存储写入失败，刚才的改动没有保存；腾出空间后点右上角保存状态补写",
          );
          return { status: "failed", value };
        }
        current = next;
      }
    }

    setStatus(key, "failed");
    pending.set(key, value);
    return { status: "failed", value };
  });
}

/** 把之前没写进去的键再试一遍（清出空间后点一下就能补齐） */
export async function retrySaves(): Promise<boolean> {
  let allOk = true;
  for (const [key, value] of [...pending]) {
    const result = await persist(key, value as never, shrinkers.get(key) as never);
    if (result.status === "failed") allOk = false;
  }
  if (allOk) warn("已全部补写进本机存储");
  return allOk;
}

/** 没挂载 hook 的地方（如导入预设时写别场活动的购物车）直接落盘 */
export async function writeSnapshot<T>(
  key: string,
  value: T,
  shrink?: (value: T) => T | null,
): Promise<SaveStatus> {
  const result = await persist(key, value, shrink);
  return result.status;
}

async function readFromStorage<T>(key: string, initial: T): Promise<T> {
  try {
    const raw = await kv().read(key);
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
 * 与本机存储同步的状态。
 * 写入是乐观的：改动立刻反映到界面，磁盘写放在后台；
 * 需要确认写成功的地方（比如结账）可以 await update 的返回值。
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
    async (next: T): Promise<SaveStatus> => {
      const seq = (writeSeq.get(key) ?? 0) + 1;
      writeSeq.set(key, seq);
      current.current = next;
      setValue(next);
      const result = await persist(key, next, shrink);
      // 写的时候被瘦身过，界面上的内容也要跟着少掉那几张图
      if (result.value !== next && writeSeq.get(key) === seq) {
        current.current = result.value;
        setValue(result.value);
      }
      return result.status;
    },
    [key, shrink],
  );

  const update = useCallback(
    (patch: T | ((prev: T) => T)): Promise<SaveStatus> => {
      const next =
        typeof patch === "function" ? (patch as (prev: T) => T)(current.current) : patch;
      return write(next);
    },
    [write],
  );

  useEffect(() => {
    let cancelled = false;
    const seqAtMount = writeSeq.get(key) ?? 0;

    void readFromStorage(key, initial).then((loaded) => {
      if (cancelled) return;
      // 挂载之后已经有过改动，就别用读回来的旧值盖掉它
      if ((writeSeq.get(key) ?? 0) === seqAtMount) {
        current.current = loaded;
        setValue(loaded);
      }
      setReady(true);
    });

    const apply = (incoming: unknown) => {
      current.current = incoming as T;
      setValue(incoming as T);
    };
    const group = listeners.get(key) ?? new Set();
    group.add(apply);
    listeners.set(key, group);
    watchStorage();

    return () => {
      cancelled = true;
      group.delete(apply);
    };
    // initial 只在首次挂载用一次，之后由磁盘值接管
  }, [key]);

  return [value, update, ready] as const;
}

export function yuan(amount: number): string {
  return `¥${amount.toFixed(2)}`;
}

/** 单价 0 是合法的「免费」货物，界面上不写 ¥0.00 */
export function priceLabel(amount: number): string {
  return amount === 0 ? "免费" : yuan(amount);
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
