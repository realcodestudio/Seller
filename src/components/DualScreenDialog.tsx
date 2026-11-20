"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ImagePlus, MonitorSmartphone, RefreshCw, WifiOff, X } from "lucide-react";
import Dialog from "./Dialog";
import ImageCropperDialog, { PROMO } from "./ImageCropperDialog";
import Switch from "./Switch";
import Tile from "./Tile";
import {
  DISPLAY_PORTS,
  displayUrl,
  readDisplayAddresses,
  readDisplayStatus,
  type DisplayStatus,
} from "@/lib/display";
import { isDesktop } from "@/lib/desktop";
import { useAppSettings } from "@/lib/settings";
import type { SaveStatus } from "@/lib/storage";

interface Props {
  open: boolean;
  /** 本场活动的空车宣传图，按顺序在顾客屏上轮播 */
  promos: string[];
  /** 交回售货页落盘：图片体积大，写不进本机存储要在那边说一声 */
  onPromos: (next: string[]) => SaveStatus | Promise<SaveStatus> | void;
  onNotify: (message: string, tone?: "ok" | "warn") => void;
  onClose: () => void;
}

/** 平板每半秒取一次数据，超过三秒没来就当它掉线了 */
const OFFLINE_AFTER = 3000;
/** 和 Rust 侧的 MAX_PROMOS 对齐：一轮播十几张够长了 */
const MAX_PROMOS = 12;

function elapsed(ms: number): string {
  if (ms < 2000) return "刚刚";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} 秒前`;
  return `${Math.floor(s / 60)} 分钟前`;
}

function describe(status: DisplayStatus | null, now: number): string {
  if (!isDesktop()) return "双屏模式只在桌面版可用";
  if (!status) return "正在确认服务状态…";
  if (!status.running) return "服务未启动，端口可能被占用";
  if (!status.lastPoll) return "服务已在监听，平板尚未连接";
  const gap = now - status.lastPoll;
  // 平板用哪张网卡进来，这里就报哪个地址，省得对着三行网址猜
  const via = status.lastAddr ? ` · ${status.lastAddr}` : "";
  return gap > OFFLINE_AFTER
    ? `平板已断开，最后同步 ${elapsed(gap)}${via}`
    : `平板已连接 · ${elapsed(gap)}同步${via}`;
}

const readImage = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`${file.name} 读取失败`));
    reader.readAsDataURL(file);
  });

/** 空车时顾客屏轮播的那几张图：多选本地图片 → 逐张裁剪 → 整套写回活动 */
function PromoGallery({
  promos,
  onPromos,
  onNotify,
}: {
  promos: string[];
  onPromos: Props["onPromos"];
  onNotify: Props["onNotify"];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);

  const pick = async (chosen: File[]) => {
    const room = MAX_PROMOS - promos.length;
    if (room <= 0) {
      onNotify(`宣传图最多 ${MAX_PROMOS} 张`, "warn");
      return;
    }
    if (chosen.length > room) onNotify(`只能再加 ${room} 张，超出的未添加`, "warn");
    try {
      setPending(await Promise.all(chosen.slice(0, room).map(readImage)));
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "图片读取失败", "warn");
    }
  };

  const cropOne = (dataUrl: string) => {
    setPending((rest) => rest.slice(1));
    onPromos([...promos, dataUrl].slice(0, MAX_PROMOS));
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: "none" }}
          onChange={(e) => {
            // 先把文件抄成数组：input.value 一清空，手上那个 FileList 会跟着空掉
            const listed = Array.from(e.target.files ?? []);
            e.target.value = "";
            const chosen = listed.filter((file) => file.type.startsWith("image/"));
            if (chosen.length) void pick(chosen);
            // 一个文件都没选是用户按了取消，别当成错误报
            else if (listed.length) onNotify("所选文件不是图片", "warn");
          }}
        />
        <div className="t-label" style={{ flex: 1, minWidth: 0, opacity: 0.7 }}>
          空车宣传图（{promos.length} 张）
        </div>
        <Tile
          icon={ImagePlus}
          label="添加图片"
          tone="tonal"
          onClick={() => fileRef.current?.click()}
        />
      </div>

      {promos.length === 0 ? (
        <div
          className="muted"
          style={{
            marginTop: 8,
            padding: "12px 14px",
            borderRadius: "var(--shape-m)",
            background: "var(--md-surface-container)",
            lineHeight: 1.5,
          }}
        >
          购物车空着时顾客屏轮播这几张图，不加则仍显示清单。
        </div>
      ) : (
        <>
          <div
            style={{
              marginTop: 10,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
              gap: 10,
            }}
          >
            {promos.map((image, index) => (
              <div key={`${index}-${image.slice(-24)}`} style={{ position: "relative" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt={`宣传图 ${index + 1}`}
                  style={{
                    width: "100%",
                    aspectRatio: "4 / 3",
                    objectFit: "cover",
                    display: "block",
                    borderRadius: "var(--shape-m)",
                    background: "var(--md-surface-container)",
                  }}
                />
                <div style={{ position: "absolute", right: 6, bottom: 6, display: "flex", gap: 4 }}>
                  {confirmIndex === index ? (
                    <>
                      <Tile
                        icon={Check}
                        label="确认删除"
                        iconOnly
                        tone="danger"
                        style={{ width: 46, height: 46, minWidth: 46, minHeight: 46 }}
                        onClick={() => {
                          onPromos(promos.filter((_, i) => i !== index));
                          setConfirmIndex(null);
                        }}
                      />
                      <Tile
                        icon={X}
                        label="取消"
                        iconOnly
                        tone="neutral"
                        style={{ width: 46, height: 46, minWidth: 46, minHeight: 46 }}
                        onClick={() => setConfirmIndex(null)}
                      />
                    </>
                  ) : (
                    <Tile
                      icon={X}
                      label={`删掉第 ${index + 1} 张`}
                      iconOnly
                      tone="neutral"
                      style={{ width: 46, height: 46, minWidth: 46, minHeight: 46 }}
                      onClick={() => setConfirmIndex(index)}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="muted" style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5 }}>
            按 4:3 存成横幅，
            轮播间隔在 <code>src-tauri/static/display.html</code> 里改 <code>PROMO_MS</code>。
          </div>
        </>
      )}

      {pending.length > 0 && (
        <ImageCropperDialog
          open
          src={pending[0]}
          ratio={PROMO}
          heading={`裁剪宣传图（还剩 ${pending.length} 张）`}
          onClose={() => {
            if (pending.length > 1) {
              onNotify(`未完成裁剪，剩余 ${pending.length - 1} 张未添加`, "warn");
            }
            setPending([]);
          }}
          onDone={cropOne}
        />
      )}
    </>
  );
}

/** 双屏模式设置：开服务、看平板在不在，iPad 那边只需要一个网址 */
export default function DualScreenDialog({
  open,
  promos,
  onPromos,
  onNotify,
  onClose,
}: Props) {
  const { settings, patch } = useAppSettings();
  const [status, setStatus] = useState<DisplayStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [hosts, setHosts] = useState<string[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const tick = () => {
      setNow(Date.now());
      void readDisplayStatus().then((next) => {
        if (!cancelled) setStatus(next);
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open]);

  /** 网卡地址要问系统，所以只在打开弹窗、换端口和点刷新时读，不跟着状态每秒读一次 */
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void readDisplayAddresses().then((next) => {
      if (!cancelled) setHosts(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, reload, settings.dualPort]);

  // 平板从没来过不算掉线，那是「等着 iPad 打开」的状态
  const offline =
    !!status?.running && status.lastPoll > 0 && now - status.lastPoll > OFFLINE_AFTER;

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`已复制 ${url}`);
    } catch {
      onNotify("复制失败，地址要手动输入", "warn");
    }
  };

  const setPort = async (port: number) => {
    if (port === settings.dualPort) return;
    // 端口一改，售货页那边的服务会按新端口重开，这里只负责把设置落盘
    const result: SaveStatus = await patch({ dualPort: port });
    if (result === "failed") onNotify("端口设置没能写进本机存储", "warn");
  };

  const toggle = async (checked: boolean) => {
    const result: SaveStatus = await patch({ dualScreen: checked });
    if (result === "failed") onNotify("双屏模式开关没能写入本机存储", "warn");
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={620}
      title="双屏模式"
      subtitle="平板与电脑连同一个网络，显示顾客这一单"
      footer={
        <button className="btn btn-filled" onClick={onClose}>
          完成
        </button>
      }
    >
      <Switch
        checked={settings.dualScreen}
        label="顾客屏"
        hint={
          settings.dualScreen
            ? "购物车一变就推给平板"
            : "本机在内网开放一个只读页面，平板断线不影响售货"
        }
        icon={MonitorSmartphone}
        onChange={(checked) => void toggle(checked)}
      />

      {settings.dualScreen && (
        <>
          <div
            style={{
              marginTop: 12,
              padding: "12px 14px",
              borderRadius: "var(--shape-m)",
              background: "var(--md-surface-container)",
              color: offline ? "var(--md-error)" : undefined,
              fontWeight: 650,
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            {offline && <WifiOff size={20} strokeWidth={2.4} />}
            <span style={{ minWidth: 0 }}>{describe(status, now)}</span>
          </div>

          <div className="flex items-center gap-3" style={{ margin: "16px 0 8px" }}>
            <div className="t-label" style={{ flex: 1, minWidth: 0, opacity: 0.7 }}>
              本机网卡地址
            </div>
            <Tile
              icon={RefreshCw}
              label="刷新"
              tone="tonal"
              onClick={() => setReload((n) => n + 1)}
            />
          </div>
          {hosts.length === 0 ? (
            <div
              className="muted"
              style={{
                padding: "12px 14px",
                borderRadius: "var(--shape-m)",
                background: "var(--md-surface-container)",
              }}
            >
              没读到本机网卡地址，点右上角「刷新」。
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {hosts.map((host) => {
                const url = displayUrl(host, settings.dualPort);
                return (
                  <div key={url} className="flex items-center gap-3">
                    <input
                      className="field"
                      readOnly
                      value={url}
                      onFocus={(e) => e.currentTarget.select()}
                      style={{ flex: 1, minWidth: 0, fontVariantNumeric: "tabular-nums" }}
                    />
                    {status?.lastAddr === host && (
                      <span className="badge badge-soft">平板在用</span>
                    )}
                    <Tile icon={Copy} label="复制" tone="tonal" onClick={() => void copy(url)} />
                  </div>
                );
              })}
            </div>
          )}
          <div className="muted" style={{ marginTop: 10, lineHeight: 1.5 }}>
            地址取平板所连那张网卡；平板连上后，对应那行会标出「平板在用」。
            在收银机预览排版：{" "}
            <b style={{ fontVariantNumeric: "tabular-nums" }}>
              http://127.0.0.1:{settings.dualPort}/display
            </b>
            。
          </div>

          <div className="t-label" style={{ margin: "16px 0 8px", opacity: 0.7 }}>
            端口
          </div>
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            {DISPLAY_PORTS.map((port) => (
              <button
                key={port}
                type="button"
                className={`chip ${settings.dualPort === port ? "chip-selected" : ""}`}
                onClick={() => void setPort(port)}
              >
                {port}
              </button>
            ))}
          </div>

          <div className="divider" style={{ margin: "16px 0" }} />
          <PromoGallery promos={promos} onPromos={onPromos} onNotify={onNotify} />

          <div className="divider" style={{ margin: "16px 0" }} />
          <ol
            className="muted"
            style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6, lineHeight: 1.5 }}
          >
            <li>平板要和电脑在同一个网络，电脑开热点也行。</li>
            <li>首次监听时 Windows 防火墙要放行专用和公用两种网络。</li>
            <li>Safari 打开地址后「添加到主屏幕」，自动锁定设为永不。</li>
            <li>顾客屏只出示品名、单价、数量、合计，不含成本与账目。</li>
          </ol>
        </>
      )}
    </Dialog>
  );
}
