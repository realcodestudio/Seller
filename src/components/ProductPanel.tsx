"use client";

import { useMemo, useRef, useState } from "react";
import { BadgePercent, Boxes, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import MarqueeText from "./MarqueeText";
import ProductEditDialog from "./ProductEditDialog";
import ProductPriceDialog from "./ProductPriceDialog";
import Tile from "./Tile";
import type { CartLine, Category, Product } from "@/lib/types";
import { freeQty, inCartQty, stockView, type StockView } from "@/lib/stock";
import { productImage } from "@/lib/product-image";
import { priceLabel, yuan } from "@/lib/storage";

interface Props {
  products: Product[];
  categories: Category[];
  cart: CartLine[];
  /** 本场已售件数，货物 id → 件数；录过进货数才会用到 */
  sold: Record<string, number>;
  onAdd: (product: Product) => void;
  /** 加货、删货、改价、归类都在货架管理窗口里 */
  onOpenManager: () => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onAddOnce: (product: Product, price: number) => void;
  /** 改价弹窗里写的说明，落到这一单的备注 */
  onNote: (text: string) => void;
}

const ALL = "all";
const LOOSE = "loose";
/** 按住这么久算「长按出选项」，再短都只当点一下加购 */
const HOLD_MS = 480;
const MOVE_TOLERANCE = 12;

/** 分类 id → 归属；没分类或分类已被删掉的都算未分类 */
const isLoose = (product: Product, categories: Category[]) =>
  !product.categoryId || !categories.some((c) => c.id === product.categoryId);

/** 结存先减车上占住的，所以加一减一货架上立刻就跟着变 */
function stockBadge(stock: StockView, free: number) {
  if (!stock.tracked) return null;
  if (stock.soldOut) return { text: "已售罄", urgent: true };
  if (free <= 0) return { text: "已全部在车上", urgent: false };
  return { text: `剩 ${free} 件`, urgent: false };
}

export default function ProductPanel({
  products,
  categories,
  cart,
  sold,
  onAdd,
  onOpenManager,
  onUpdateProduct,
  onDeleteProduct,
  onAddOnce,
  onNote,
}: Props) {
  const [keyword, setKeyword] = useState("");
  const [tab, setTab] = useState<string>(ALL);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [priceTarget, setPriceTarget] = useState<Product | null>(null);

  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const tabs = useMemo(() => {
    const filled = categories
      .map((c) => ({
        id: c.id,
        name: c.name,
        count: products.filter((p) => p.categoryId === c.id).length,
      }))
      .filter((c) => c.count > 0);
    const loose = products.filter((p) => isLoose(p, categories)).length;
    return [
      { id: ALL, name: "全部", count: products.length },
      ...filled,
      ...(loose > 0 ? [{ id: LOOSE, name: "未分类", count: loose }] : []),
    ];
  }, [categories, products]);

  const visible = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    return products.filter((p) => {
      if (tab === LOOSE) return isLoose(p, categories);
      if (tab !== ALL && p.categoryId !== tab) return false;
      return !k || `${p.name}${p.spec ?? ""}`.toLowerCase().includes(k);
    });
  }, [categories, keyword, products, tab]);

  const qtyOf = (product: Product) => inCartQty(cart, product.id);

  const selected = products.find((p) => p.id === selectedId) ?? null;
  const selectedStock = selected ? stockView(selected, sold[selected.id] ?? 0) : null;
  const selectedFree =
    selected && selectedStock ? freeQty(selectedStock.left, qtyOf(selected)) : 0;
  const selectedBadge = selectedStock ? stockBadge(selectedStock, selectedFree) : null;

  const stopHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const startHold = (e: React.PointerEvent<HTMLDivElement>, product: Product) => {
    if (e.button !== 0) return;
    stopHold();
    suppressClick.current = false;
    const gesture = { timer: 0, x: e.clientX, y: e.clientY };
    gesture.timer = window.setTimeout(() => {
      suppressClick.current = true;
      setSelectedId(product.id);
      stopHold();
    }, HOLD_MS);
    hold.current = gesture;
  };

  /** 手指滑动翻页时别把长按误触发出来 */
  const driftHold = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = hold.current;
    if (!gesture) return;
    if (
      Math.abs(e.clientX - gesture.x) > MOVE_TOLERANCE ||
      Math.abs(e.clientY - gesture.y) > MOVE_TOLERANCE
    )
      stopHold();
  };

  const tapProduct = (product: Product) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onAdd(product);
  };

  return (
    <section className="card flex-[3]">
      <div className="card-head">
        <div className="t-display">货架</div>
        <div className="flex items-center gap-2">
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
          <Tile icon={Boxes} label="货架管理" tone="primary" onClick={onOpenManager} />
        </div>
      </div>

      <div className="card-body">
        {tabs.length > 1 && (
          <div className="chip-row">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={`chip ${tab === t.id ? "chip-selected" : ""}`}
                onClick={() => setTab(t.id)}
              >
                <MarqueeText>{t.name}</MarqueeText>
                <span style={{ opacity: 0.6 }}>{t.count}</span>
              </button>
            ))}
          </div>
        )}

        {products.length === 0 ? (
          <div className="muted" style={{ padding: 32, textAlign: "center" }}>
            <div>这场活动还没有货物</div>
            <div style={{ marginTop: 18 }}>
              <Tile
                icon={Boxes}
                label="货架管理"
                tone="tonal"
                onClick={onOpenManager}
              />
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="muted" style={{ padding: 24, textAlign: "center" }}>
            这一类里没有匹配的商品
          </div>
        ) : (
          <div className="goods-grid">
            {visible.map((p) => {
              const qty = qtyOf(p);
              const stock = stockView(p, sold[p.id] ?? 0);
              const free = freeQty(stock.left, qty);
              const badge = stockBadge(stock, free);
              const out = stock.tracked && free <= 0;
              const discounted =
                p.basePrice !== undefined && p.price < p.basePrice;
              const sel = selectedId === p.id;
              return (
                <div
                  key={p.id}
                  data-flip-id={p.id}
                  role="button"
                  tabIndex={0}
                  className={`goods ${sel ? "goods-selected" : ""}${out ? " goods-out" : ""}`}
                  aria-label={
                    `${p.name}，点击加入购物车，长按显示选项` +
                    (badge ? `，${badge.text}` : "")
                  }
                  onClick={() => tapProduct(p)}
                  onPointerDown={(e) => startHold(e, p)}
                  onPointerMove={driftHold}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onAdd(p);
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
                  <MarqueeText className="goods-name">{p.name}</MarqueeText>
                  <MarqueeText className="muted">
                    {p.spec ?? "　"}
                    {p.barcode && (
                      <span style={{ marginLeft: 6, opacity: 0.8 }}>
                        · {p.barcode}
                      </span>
                    )}
                    {badge && (
                      <span className={badge.urgent ? "stock-out" : "stock-left"}>
                        {`· ${badge.text}`}
                      </span>
                    )}
                  </MarqueeText>

                  <div className="goods-foot">
                    <MarqueeText
                      className="t-price"
                      style={{ color: "var(--md-primary)" }}
                    >
                      {priceLabel(p.price)}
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
                    </MarqueeText>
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

      {selected && (
        <div className="goods-actions">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              className="truncate"
              style={{ fontWeight: 700, fontSize: 16 }}
            >
              {selected.name}
            </div>
            <div className="muted">
              已选中 · 现价 {priceLabel(selected.price)}
              {selected.spec ? ` · ${selected.spec}` : ""}
              {selectedStock &&
                selectedBadge &&
                ` · 已售 ${selectedStock.sold} · ${selectedBadge.text}`}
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
        </div>
      )}

      <ProductEditDialog
        open={editTarget !== null}
        product={editTarget}
        categories={categories}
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
        onNote={onNote}
      />
    </section>
  );
}
