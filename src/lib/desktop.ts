export type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

declare global {
  interface Window {
    __TAURI__?: { core?: { invoke?: Invoke } };
  }
}

const tauriInvoke = (): Invoke | undefined =>
  typeof window === "undefined" ? undefined : window.__TAURI__?.core?.invoke;

/** 跑在 Tauri 窗口里（数据落在本机文件），否则是普通网页（数据落在浏览器存储） */
export const isDesktop = (): boolean => typeof tauriInvoke() === "function";

export function invokeTauri(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<unknown> {
  const invoke = tauriInvoke();
  if (!invoke) throw new Error("当前不是桌面端");
  return invoke(cmd, args);
}
