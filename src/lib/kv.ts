import { invokeTauri, isDesktop } from "./desktop";

export type KvBackendKind = "browser" | "desktop";

export interface KvBackend {
  readonly kind: KvBackendKind;
  /** 浏览器 localStorage 有配额上限，写不下要靠瘦身重试；桌面写文件没有这个限制 */
  readonly quotaLimited: boolean;
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const browserBackend: KvBackend = {
  kind: "browser",
  quotaLimited: true,
  async read(key) {
    return window.localStorage.getItem(key);
  },
  async write(key, value) {
    window.localStorage.setItem(key, value);
  },
  async remove(key) {
    window.localStorage.removeItem(key);
  },
};

const desktopBackend: KvBackend = {
  kind: "desktop",
  quotaLimited: false,
  async read(key) {
    const raw = await invokeTauri("kv_get", { key });
    return typeof raw === "string" ? raw : null;
  },
  async write(key, value) {
    await invokeTauri("kv_set", { key, value });
  },
  async remove(key) {
    await invokeTauri("kv_remove", { key });
  },
};

let backend: KvBackend | null = null;

export const kv = (): KvBackend => {
  if (!backend) backend = isDesktop() ? desktopBackend : browserBackend;
  return backend;
};
