"use client";

import { useMemo, useState } from "react";
import {
  BadgePercent,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import ProductEditDialog from "./ProductEditDialog";
import ProductPriceDialog from "./ProductPriceDialog";
import Tile from "./Tile";
import type { CartLine, Product } from "@/lib/types";
import { productImage } from "@/lib/product-image";
import { yuan } from "@/lib/storage";

interface Props {
  products: Product[];
  cart: CartLine[];
  onAdd: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onAddOnce: (product: Product, price: number) => void;
}

export default function ProductPanel({
  products,
  cart,
  onAdd,
  onUpdateProduct,
  onDeleteProduct,
  onAddOnce,
}: Props) {
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [priceTarget, setPriceTarget] = useState<Product | null>(null);

  const visible = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return products;
    return products.filter((p) =>
      `${p.name}${p.spec ?? ""}`.toLowerCase().includes(k),
    );
  }, [products, keyword]);

  const qtyOf = (product: Product) =>
    cart
      .filter((l) => l.productId === product.id || l.sourceId === product.id)
      .reduce((sum, l) => sum + l.qty, 0);

  const selected = products.find((p) => p.id === selectedId) ?? null;

  return (
    <section className="card flex-[3]">
      <div className="card-head">
        <div className="t-display">货架</div>
        <div className="flex items-center gap-2" style={{ width: 260 }}>
          <input
            className="field"
            inputMode="search"
            placeholder="搜索商品"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {keyword ? (
            <button
              className="icon-btn"
              onClick={() => setKeyword("")}
              aria-label="清除搜索"
            >
              <X size={22} />
            </button>
          ) : (
            <span className="icon-btn" style={{ pointerEvents: "none" }}>
              <Search size={22} />
            </span>
          )}
        </div>
      </div>

      <div className="card-body">
        {visible.length === 0 ? (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>
            没有匹配的商品
          </div>
        ) : (
          <div className="goods-grid">
            {visible.map((p) => {
              const qty = qtyOf(p);
              const discounted =
                p.basePrice !== undefined && p.price < p.basePrice;
              const sel = selectedId === p.id;
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  className={`goods ${sel ? "goods-selected" : ""}`}
                  onClick={() => setSelectedId(sel ? null : p.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(sel ? null : p.id);
                    }
                  }}
                >
                  {qty > 0 && <span className="badge qty-float">{qty}</span>}
                  {discounted && (
                    <span
                      className="badge"
                      style={{
                        position: "absolute",
                        top: 8,
                        left: 8,
                        height: 24,
                        fontSize: 12,
                        background: "var(--md-tertiary-container)",
                        color: "var(--md-on-tertiary-container)",
                      }}
                    >
                      特价
                    </span>
                  )}

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="goods-img"
                    src={productImage(p.name, p.image)}
                    alt={p.name}
                  />
                  <div className="goods-name">{p.name}</div>
                  <div className="muted">
                    {p.spec ?? "　"}
                    {p.barcode && (
                      <span style={{ marginLeft: 6, opacity: 0.8 }}>
                        · {p.barcode}
                      </span>
                    )}
                  </div>

                  <div className="goods-foot">
                    <div className="t-price" style={{ color: "var(--md-primary)" }}>
                      {yuan(p.price)}
                      {discounted && (
                        <span
                          className="muted"
                          style={{
                            marginLeft: 6,
                            fontSize: 13,
                            textDecoration: "line-through",
                          }}
                        >
                          {yuan(p.basePrice!)}
                        </span>
                      )}
                    </div>
                    <Tile
                      icon={Plus}
                      label="加入"
                      tone="tonal"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAdd(p);
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="goods-actions">
        {selected ? (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="truncate"
                style={{ fontWeight: 700, fontSize: 16 }}
              >
                {selected.name}
              </div>
              <div className="muted">
                已选中 · 现价 {yuan(selected.price)}
                {selected.spec ? ` · ${selected.spec}` : ""}
              </div>
            </div>
            <Tile
              icon={Pencil}
              label="编辑商品信息"
              tone="neutral"
              onClick={() => setEditTarget(selected)}
            />
            <Tile
              icon={BadgePercent}
              label="编辑价格"
              tone="tertiary"
              onClick={() => setPriceTarget(selected)}
            />
            <Tile
              icon={Trash2}
              label="删除商品"
              tone="danger"
              onClick={() => {
                onDeleteProduct(selected);
                setSelectedId(null);
              }}
            />
            <Tile
              icon={X}
              label="收起"
              tone="neutral"
              onClick={() => setSelectedId(null)}
            />
          </>
        ) : (
          <div className="muted" style={{ flex: 1 }}>
            请选择商品
          </div>
        )}
      </div>

      <ProductEditDialog
        open={editTarget !== null}
        product={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={(next) => {
          onUpdateProduct(next);
          setEditTarget(null);
        }}
      />
      <ProductPriceDialog
        open={priceTarget !== null}
        product={priceTarget}
        onClose={() => setPriceTarget(null)}
        onApply={(product, price) => {
          onUpdateProduct({ ...product, price });
          setPriceTarget(null);
        }}
        onAddOnce={(product, price) => {
          onAddOnce(product, price);
          setPriceTarget(null);
        }}
      />
    </section>
  );
}
