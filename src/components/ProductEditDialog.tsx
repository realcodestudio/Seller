"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import Dialog from "./Dialog";
import ImageField from "./ImageField";
import MarqueeText from "./MarqueeText";
import { productImage } from "@/lib/product-image";
import { priceLabel, uid, yuan } from "@/lib/storage";
import type { Activity, Category, Product } from "@/lib/types";

interface Props {
  open: boolean;
  /** 传 null 表示货架上新增一件货物 */
  product: Product | null;
  /** 这场活动的分类，空数组就不显示归类那一栏 */
  categories?: Category[];
  /** 新增时可以改成从别的活动挑货，传进来才给这个入口 */
  copySources?: Activity[];
  onClose: () => void;
  onSave: (product: Product) => void;
  onCopyFrom?: (source: Activity, products: Product[]) => void;
}

export default function ProductEditDialog({
  open,
  product,
  categories = [],
  copySources = [],
  onClose,
  onSave,
  onCopyFrom,
}: Props) {
  const [name, setName] = useState("");
  const [spec, setSpec] = useState("");
  const [price, setPrice] = useState("");
  const [barcode, setBarcode] = useState("");
  const [stock, setStock] = useState("");
  const [image, setImage] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [copying, setCopying] = useState(false);
  /** 复制流程走两步：先定来源活动，再在那场的货物里勾选 */
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    setSpec(product?.spec ?? "");
    setPrice(product ? String(product.price) : "");
    setBarcode(product?.barcode ?? "");
    setStock(product?.stock === undefined ? "" : String(product.stock));
    setImage(product?.image ?? "");
    setCategoryId(product?.categoryId ?? "");
    setCopying(false);
    setSourceId(null);
    setPicked([]);
  }, [open, product]);

  const isNew = product === null;
  const canCopy = isNew && onCopyFrom !== undefined && copySources.length > 0;
  const source = copySources.find((a) => a.id === sourceId) ?? null;
  const allPicked = source !== null && picked.length === source.products.length;

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));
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
          ? copying
            ? source
              ? `${source.name} · 已选 ${picked.length} 件`
              : "复制来源活动"
            : "单价留空记为免费"
          : product.spec
            ? `${product.name} · ${product.spec}`
            : product.name
      }
      footer={
        <>
          <button className="btn btn-text" onClick={onClose}>
            取消
          </button>
          {copying ? (
            source && (
              <button
                className="btn btn-filled"
                disabled={picked.length === 0}
                onClick={() =>
                  onCopyFrom?.(
                    source,
                    source.products.filter((p) => picked.includes(p.id)),
                  )
                }
              >
                复制 {picked.length} 件货物
              </button>
            )
          ) : (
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
          )}
        </>
      }
    >
      {canCopy && (
        <div className="flex items-center gap-2" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`chip${copying ? "" : " chip-selected"}`}
            onClick={() => setCopying(false)}
          >
            手动添加
          </button>
          <button
            type="button"
            className={`chip${copying ? " chip-selected" : ""}`}
            onClick={() => setCopying(true)}
          >
            从其他活动复制
          </button>
        </div>
      )}

      {copying ? (
        !source ? (
          <div className="copy-menu">
            {copySources.map((a) => (
              <button
                key={a.id}
                type="button"
                className="copy-item"
                onClick={() => {
                  setSourceId(a.id);
                  setPicked([]);
                }}
              >
                <MarqueeText className="copy-name">{a.name}</MarqueeText>
                <span className="muted">{a.products.length} 件货物</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="copy-head">
              <button
                type="button"
                className="icon-btn"
                aria-label="返回活动列表"
                onClick={() => setSourceId(null)}
              >
                <ArrowLeft size={22} />
              </button>
              <MarqueeText className="copy-head-name">{source.name}</MarqueeText>
              {source.products.length > 0 && (
                <button
                  type="button"
                  className={`chip${allPicked ? " chip-selected" : ""}`}
                  onClick={() =>
                    setPicked(allPicked ? [] : source.products.map((p) => p.id))
                  }
                >
                  {allPicked ? "取消全选" : "全选"}
                </button>
              )}
            </div>
            {source.products.length === 0 ? (
              <div className="muted" style={{ padding: "18px 4px" }}>
                这场活动没有货物
              </div>
            ) : (
              <div className="copy-menu">
                {source.products.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`copy-item${on ? " copy-item-on" : ""}`}
                      onClick={() => toggle(p.id)}
                    >
                      <span className="pick-box" aria-hidden="true">
                        <Check size={18} strokeWidth={3} />
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="pick-thumb"
                        src={productImage(p.name, p.image)}
                        alt=""
                      />
                      <MarqueeText className="copy-name">
                        {p.name}
                        {p.spec && (
                          <span className="muted" style={{ marginLeft: 6 }}>
                            {p.spec}
                          </span>
                        )}
                      </MarqueeText>
                      <span className="t-price pick-price">{priceLabel(p.price)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )
      ) : (
        <>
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
                归类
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
        </>
      )}
    </Dialog>
  );
}
