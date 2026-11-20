"use client";

import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import ImageField from "./ImageField";
import { uid, yuan } from "@/lib/storage";
import type { Category, Product } from "@/lib/types";

interface Props {
  open: boolean;
  /** 传 null 表示货架上新增一件货物 */
  product: Product | null;
  /** 这场活动的分类，空数组就不显示归类那一栏 */
  categories?: Category[];
  onClose: () => void;
  onSave: (product: Product) => void;
}

export default function ProductEditDialog({
  open,
  product,
  categories = [],
  onClose,
  onSave,
}: Props) {
  const [name, setName] = useState("");
  const [spec, setSpec] = useState("");
  const [price, setPrice] = useState("");
  const [barcode, setBarcode] = useState("");
  const [stock, setStock] = useState("");
  const [image, setImage] = useState("");
  const [categoryId, setCategoryId] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    setSpec(product?.spec ?? "");
    setPrice(product ? String(product.price) : "");
    setBarcode(product?.barcode ?? "");
    setStock(product?.stock === undefined ? "" : String(product.stock));
    setImage(product?.image ?? "");
    setCategoryId(product?.categoryId ?? "");
  }, [open, product]);

  const isNew = product === null;
  // 单价留空按免费算，0 也是合法价
  const parsed = price.trim() === "" ? 0 : Number(price);
  // 进货数留空就是这件货不计库存，跟老活动一个表现
  const parsedStock = stock.trim() === "" ? undefined : Number(stock);
  const stockValid =
    parsedStock === undefined || (Number.isInteger(parsedStock) && parsedStock >= 0);
  const valid =
    name.trim().length > 0 && Number.isFinite(parsed) && parsed >= 0 && stockValid;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={520}
      title={isNew ? "添加货物" : "编辑商品信息"}
      subtitle={
        isNew
          ? "只填名称即可上架，单价留空记为免费"
          : product.spec
            ? `${product.name} · ${product.spec}`
            : product.name
      }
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
                id: product?.id ?? uid(),
                name: name.trim(),
                spec: spec.trim() || undefined,
                price: parsed,
                barcode: barcode.trim() || undefined,
                stock: parsedStock,
                image: image.trim(),
                basePrice: product?.basePrice,
                categoryId: categoryId || undefined,
              })
            }
          >
            {isNew ? "上架" : "保存"}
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
            {isNew ? "单价（留空＝免费）" : "当前售价"}
          </div>
          <input
            className="field"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.5"
            placeholder="0.00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          条码（选填）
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
          进货件数（留空＝不计库存）
        </div>
        <input
          className="field"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          placeholder="0"
          value={stock}
          onChange={(e) => setStock(e.target.value)}
        />
        {!stockValid && (
          <div className="muted" style={{ marginTop: 6 }}>
            进货件数要填 0 以上的整数
          </div>
        )}
      </div>

      {categories.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
            归类（货架顶部分页）
          </div>
          <select
            className="field"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">未分类</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        <div className="t-label" style={{ opacity: 0.7, marginBottom: 6 }}>
          货架图
        </div>
        <ImageField value={image} name={name || product?.name || "商品"} onChange={setImage} />
      </div>

      {product?.basePrice !== undefined &&
        Number.isFinite(parsed) &&
        product.basePrice !== parsed && (
          <div className="muted" style={{ marginTop: 12 }}>
            该商品正在促销：原价 {yuan(product.basePrice)} → 现价 {yuan(parsed)}
          </div>
        )}
    </Dialog>
  );
}
