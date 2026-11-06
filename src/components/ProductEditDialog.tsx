"use client";

import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import ImageField from "./ImageField";
import { yuan } from "@/lib/storage";
import type { Product } from "@/lib/types";

interface Props {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  onSave: (product: Product) => void;
}

export default function ProductEditDialog({ open, product, onClose, onSave }: Props) {
  const [name, setName] = useState("");
  const [spec, setSpec] = useState("");
  const [price, setPrice] = useState("");
  const [barcode, setBarcode] = useState("");
  const [image, setImage] = useState("");

  useEffect(() => {
    if (!open || !product) return;
    setName(product.name);
    setSpec(product.spec ?? "");
    setPrice(String(product.price));
    setBarcode(product.barcode ?? "");
    setImage(product.image);
  }, [open, product]);

  if (!product) return null;

  const parsed = Number(price);
  const valid = name.trim().length > 0 && parsed > 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={520}
      title="编辑商品信息"
      subtitle={product.spec ? `${product.name} · ${product.spec}` : product.name}
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          <button
            className="btn btn-filled"
            disabled={!valid}
            onClick={() =>
              onSave({
                ...product,
                name: name.trim(),
                spec: spec.trim() || undefined,
                price: parsed,
                barcode: barcode.trim() || undefined,
                image: image.trim(),
              })
            }
          >
            保存
          </button>
        </>
      }
    >
      <div>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          商品名称
        </div>
        <input
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 14 }}>
        <div>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            规格
          </div>
          <input
            className="field"
            value={spec}
            placeholder="550ml"
            onChange={(e) => setSpec(e.target.value)}
          />
        </div>
        <div>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            当前售价
          </div>
          <input
            className="field"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.5"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          条码（扫码枪识别用，选填）
        </div>
        <input
          className="field"
          inputMode="numeric"
          value={barcode}
          placeholder="6901234567890"
          onChange={(e) => setBarcode(e.target.value)}
        />
      </div>

      <div style={{ marginTop: 14 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          货架图
        </div>
        <ImageField value={image} name={name || product.name} onChange={setImage} />
      </div>

      {product.basePrice !== undefined && product.basePrice !== parsed && (
        <div className="muted" style={{ marginTop: 12 }}>
          该商品正在促销：原价 {yuan(product.basePrice)} → 现价 {yuan(parsed || 0)}
        </div>
      )}
    </Dialog>
  );
}
