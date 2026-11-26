"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import BackgroundLayer from "./BackgroundLayer";
import {
  DEFAULT_SETTINGS,
  SettingsContext,
  bgSrcOf,
  normalizeSettings,
  settingsKey,
  type AppSettingsValue,
  type BgStatus,
  type StoredSettings,
} from "@/lib/settings";
import { tokensFor } from "@/lib/theme";
import { usePersistentState } from "@/lib/storage";

/**
 * 全局设置的唯一实例：背景图只在背景层请求一次，
 * 弹窗要另发一次请求就会拿到另一张随机图，所以两边都从这里取状态。
 */
export default function SettingsProvider({ children }: { children: ReactNode }) {
  const [stored, update, ready] = usePersistentState<StoredSettings>(
    settingsKey,
    DEFAULT_SETTINGS,
  );
  const [nonce, setNonce] = useState(0);
  const [bgStatus, setBgStatus] = useState<BgStatus>("loading");

  /** 触屏长按会被系统当成右键，弹出的菜单挡住操作，所以整站不收右键 */
  useEffect(() => {
    const block = (e: MouseEvent) => e.preventDefault();
    document.addEventListener("contextmenu", block);
    return () => document.removeEventListener("contextmenu", block);
  }, []);

  const settings = useMemo(() => normalizeSettings(stored), [stored]);
  const bgSrc = bgSrcOf(settings, nonce);

  /** 强调色只改 CSS 变量，组件全部照着变量画，所以一处改完全站跟着变 */
  useEffect(() => {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(tokensFor(settings.accent))) {
      root.style.setProperty(name, value);
    }
  }, [settings.accent]);

  /**
   * 缩放用根元素的 zoom：排版、间距、热区一起变，不用逐个组件配合。
   * --ui-zoom 同时挂出去，给撑满视口的那几处尺寸除回去（vh 不参与缩放）。
   */
  useEffect(() => {
    const root = document.documentElement;
    const zoom = settings.uiScale / 100;
    root.style.setProperty("zoom", String(zoom));
    root.style.setProperty("--ui-zoom", String(zoom));
  }, [settings.uiScale]);

  const value = useMemo<AppSettingsValue>(
    () => ({
      settings,
      ready,
      patch: (next) => update((prev) => ({ ...normalizeSettings(prev), ...next })),
      bgSrc,
      bgStatus,
      shuffle: () => setNonce(Date.now()),
    }),
    [settings, ready, update, bgSrc, bgStatus],
  );

  return (
    <SettingsContext.Provider value={value}>
      <div className={settings.backgroundEnabled ? "has-bg" : undefined}>
        <BackgroundLayer onStatus={setBgStatus} />
        {children}
      </div>
    </SettingsContext.Provider>
  );
}
