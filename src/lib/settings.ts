"use client";

import { createContext, useContext } from "react";
import type { SaveStatus } from "./storage";
import { DISPLAY_PORT_DEFAULT, DISPLAY_PORTS } from "./display";
import { DEFAULT_ACCENT, normalizeAccent } from "./theme";

export const settingsKey = "sellers:settings";

/** 随机动漫图：每次请求 302 跳转到一张新图，直接当图片地址用，不需要接口解析 */
export const RANDOM_BG_API = "https://api.wolfx.jp/img.php";

export const BLUR_LEVELS = [
  { label: "无", px: 0 },
  { label: "轻", px: 4 },
  { label: "中", px: 10 },
  { label: "强", px: 18 },
] as const;

/** 所有页面共用一张背景，来源只有这两种 */
export type BgSource = "random" | "custom";

export const BG_SOURCE_LABELS: Record<BgSource, string> = {
  random: "随机动漫图",
  custom: "本地图片",
};

/** 界面缩放：百分比，整站一起放大缩小 */
export const UI_SCALE = { min: 80, max: 160, step: 5, default: 100 } as const;

export const clampScale = (raw: unknown): number => {
  const value = typeof raw === "number" ? Math.round(raw) : NaN;
  if (!Number.isFinite(value) || value < UI_SCALE.min || value > UI_SCALE.max) {
    return UI_SCALE.default;
  }
  return value;
};

export interface AppSettings {
  /** 主题强调色，六位 hex；所有主色/容器色由它算出来 */
  accent: string;
  /** 界面缩放百分比 */
  uiScale: number;
  backgroundEnabled: boolean;
  /** BLUR_LEVELS 的下标 */
  blur: number;
  source: BgSource;
  /** source 为 custom 时的本地图，data URL */
  image: string;
  /** 双屏模式：把当前购物车推给局域网里的顾客屏（只在桌面版生效） */
  dualScreen: boolean;
  /** 顾客屏服务监听的端口，被占用时可以换 */
  dualPort: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  accent: DEFAULT_ACCENT,
  uiScale: UI_SCALE.default,
  backgroundEnabled: false,
  blur: 2,
  source: "random",
  image: "",
  dualScreen: false,
  dualPort: DISPLAY_PORT_DEFAULT,
};

/** 旧版本存过 homeBackground/homeImage（主界面单独背景），现在只有一套全局背景 */
export type StoredSettings = Partial<AppSettings> & {
  homeBackground?: unknown;
  homeImage?: unknown;
};

export function normalizeSettings(raw: unknown): AppSettings {
  const item = (raw ?? {}) as StoredSettings;
  const source: BgSource =
    item.source === "custom" || item.homeBackground === "custom" ? "custom" : "random";
  const legacyImage = typeof item.homeImage === "string" ? item.homeImage : "";
  return {
    accent: normalizeAccent(item.accent),
    uiScale: clampScale(item.uiScale),
    backgroundEnabled: item.backgroundEnabled === true,
    blur: typeof item.blur === "number" && BLUR_LEVELS[item.blur] ? item.blur : DEFAULT_SETTINGS.blur,
    source,
    image: typeof item.image === "string" ? item.image : source === "custom" ? legacyImage : "",
    dualScreen: item.dualScreen === true,
    dualPort:
      typeof item.dualPort === "number" && DISPLAY_PORTS.includes(item.dualPort)
        ? item.dualPort
        : DEFAULT_SETTINGS.dualPort,
  };
}

/** 旧数据里可能没有 blur 字段（或存过别的档位），越界一律回落到中间档 */
export const blurPx = (level: number): number =>
  BLUR_LEVELS[level]?.px ?? BLUR_LEVELS[2].px;

/** 带上时间戳才能绕开浏览器缓存拿到新的一张；0 表示本次会话还没手动换过图 */
export const bgUrl = (nonce: number): string =>
  nonce ? `${RANDOM_BG_API}?t=${nonce}` : RANDOM_BG_API;

/** 背景层要显示的那张图：本地图没存进来（或写盘失败）就退回随机图 */
export const bgSrcOf = (settings: AppSettings, nonce: number): string =>
  settings.source === "custom" && settings.image ? settings.image : bgUrl(nonce);

export type BgStatus = "loading" | "ok" | "error";

export interface AppSettingsValue {
  settings: AppSettings;
  ready: boolean;
  patch: (next: Partial<AppSettings>) => Promise<SaveStatus>;
  /** 背景层正在显示的那张图；换一张只改这里，避免另发一次请求拿到不同的图 */
  bgSrc: string;
  /** 背景层的取图结果，弹窗据此提示网络问题 */
  bgStatus: BgStatus;
  shuffle: () => void;
}

export const SettingsContext = createContext<AppSettingsValue | null>(null);

export function useAppSettings(): AppSettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("缺少设置上下文");
  return value;
}
