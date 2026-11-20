"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize, RotateCw, X } from "lucide-react";
import Dialog from "./Dialog";

interface Props {
  open: boolean;
  src: string | null;
  name?: string;
  /** 裁剪框与导出尺寸，默认货架图的 1:1 */
  ratio?: CropRatio;
  heading?: string;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
}

export interface CropRatio {
  boxW: number;
  boxH: number;
  outW: number;
  outH: number;
  label: string;
}

const SQUARE: CropRatio = { boxW: 336, boxH: 336, outW: 640, outH: 640, label: "1:1" };
/** 活动卡片头图用的横幅 */
export const BANNER: CropRatio = { boxW: 336, boxH: 252, outW: 640, outH: 480, label: "4:3" };
/** 顾客屏空车轮播的宣传图：同样是 4:3，但导出翻倍，平板铺满一屏才不糊 */
export const PROMO: CropRatio = { boxW: 336, boxH: 252, outW: 1280, outH: 960, label: "4:3" };
const DPR = 2;

export default function ImageCropperDialog({
  open,
  src,
  name,
  ratio = SQUARE,
  heading = "裁剪货架图",
  onClose,
  onDone,
}: Props) {
  const { boxW: BOX_W, boxH: BOX_H, outW: OUT_W, outH: OUT_H } = ratio;
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [rot, setRot] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open || !src) return;
    setZoom(1);
    setTx(0);
    setTy(0);
    setRot(0);
    setFailed(false);
    const image = new Image();
    image.onload = () => setImg(image);
    image.onerror = () => setFailed(true);
    image.src = src;
    return () => setImg(null);
  }, [open, src]);

  const dims = (() => {
    if (!img) return null;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const swapped = rot % 180 === 90;
    const ew = swapped ? ih : iw;
    const eh = swapped ? iw : ih;
    const base = Math.max(BOX_W / ew, BOX_H / eh);
    const factor = base * zoom;
    const maxX = Math.max(0, (ew * factor - BOX_W) / 2);
    const maxY = Math.max(0, (eh * factor - BOX_H) / 2);
    return { iw, ih, factor, maxX, maxY };
  })();

  const clamp = useCallback(() => {
    if (!dims) return;
    setTx((v) => Math.min(dims.maxX, Math.max(-dims.maxX, v)));
    setTy((v) => Math.min(dims.maxY, Math.max(-dims.maxY, v)));
  }, [dims]);

  useEffect(() => {
    clamp();
  }, [zoom, rot, clamp]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img || !dims) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = DPR;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate((BOX_W / 2 + tx) * s, (BOX_H / 2 + ty) * s);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(dims.factor * s, dims.factor * s);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  }, [img, dims, zoom, tx, ty, rot]);

  const confirm = () => {
    if (!img || !dims) return;
    const k = OUT_W / BOX_W;
    const out = document.createElement("canvas");
    out.width = OUT_W;
    out.height = OUT_H;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.translate((BOX_W / 2 + tx) * k, (BOX_H / 2 + ty) * k);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(dims.factor * k, dims.factor * k);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    onDone(out.toDataURL("image/jpeg", 0.85));
  };

  const sizeKb = src ? Math.round((src.length * 0.75) / 1024) : 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={420}
      title={heading}
      subtitle={`${name ?? "图片"} · ${ratio.label} 比例，拖动移动，滚轮缩放`}
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-filled" disabled={!dims} onClick={confirm}>
            使用该图
          </button>
        </>
      }
    >
      <div
        style={{
          position: "relative",
          width: BOX_W,
          height: BOX_H,
          margin: "0 auto",
          borderRadius: "var(--shape-m)",
          overflow: "hidden",
          touchAction: "none",
          cursor: "grab",
          boxShadow: "inset 0 0 0 2px color-mix(in srgb, var(--md-primary) 45%, transparent)",
        }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          const dy = e.clientY - drag.current.y;
          drag.current = { x: e.clientX, y: e.clientY };
          setTx((v) => v + dx);
          setTy((v) => v + dy);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onWheel={(e) => {
          setZoom((v) => Math.min(4, Math.max(1, v - Math.sign(e.deltaY) * 0.12)));
        }}
      >
        <canvas
          ref={canvasRef}
          width={BOX_W * DPR}
          height={BOX_H * DPR}
          style={{ width: BOX_W, height: BOX_H, display: "block" }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.35) 1px, transparent 1px)",
            backgroundSize: `${BOX_W / 3}px ${BOX_H / 3}px`,
          }}
        />
      </div>

      <div className="flex items-center gap-3" style={{ marginTop: 16 }}>
        <button
          className="icon-btn"
          onClick={() => setRot((v) => (v + 90) % 360)}
          aria-label="旋转 90 度"
        >
          <RotateCw size={24} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            setZoom(1);
            setTx(0);
            setTy(0);
          }}
          aria-label="重置"
        >
          <Maximize size={24} />
        </button>
        <input
          type="range"
          min={1}
          max={4}
          step={0.02}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ flex: 1, height: 40 }}
          aria-label="缩放"
        />
        <button className="icon-btn" onClick={onClose} aria-label="关闭">
          <X size={24} />
        </button>
      </div>

      <div
        className={failed ? "" : "muted"}
        style={{
          marginTop: 10,
          textAlign: "center",
          fontSize: 13,
          fontWeight: failed ? 700 : 400,
          color: failed ? "var(--md-error)" : undefined,
        }}
      >
        {failed
          ? "图片无法读取，可能已损坏或格式不支持"
          : `缩放 ${zoom.toFixed(2)}× · 导出 ${OUT_W}×${OUT_H} JPEG · 约 ${sizeKb} KB`}
      </div>
    </Dialog>
  );
}
