"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import Dialog from "./Dialog";
import MarqueeText from "./MarqueeText";
import ProductEditDialog from "./ProductEditDialog";
import Tile from "./Tile";
import type { Activity, Category, Product } from "@/lib/types";
import { productImage } from "@/lib/product-image";
import { priceLabel, yuan } from "@/lib/storage";

interface Props {
  open: boolean;
  products: Product[];
  categories: Category[];
  /** 其他活动，添加货物时从里面挑货复制 */
  others: Activity[];
  onClose: () => void;
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onAddCategory: (name: string) => void;
  onRenameCategory: (id: string, name: string) => void;
  onDeleteCategory: (id: string) => void;
  onCopyFrom: (source: Activity, products: Product[]) => void;
  /** 扫到的条码：把这行货物滚动到眼前并点亮一下 */
  reveal: { code: string; at: number } | null;
}

/** 货架管理：加货、删货、改价改信息、建分类与归类都在这一扇窗口里 */
export default function ShelfManagerDialog({
  open,
  products,
  categories,
  others,
  onClose,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onCopyFrom,
  reveal,
}: Props) {
  const [newCategory, setNewCategory] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmProduct, setConfirmProduct] = useState<string | null>(null);
  const [confirmCategory, setConfirmCategory] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLDivElement>());
  const seenScan = useRef(0);

  /** 扫码枪在这扇窗口里只导航：滚动到那行货物并点亮一下 */
  useEffect(() => {
    if (!reveal || seenScan.current === reveal.at) return;
    seenScan.current = reveal.at;
    // 加货/编辑弹窗压在上面的时候不抢它的输入
    if (addOpen || editing !== null) return;
    const hit = products.find(
      (p) => (p.barcode ?? "").trim().toLowerCase() === reveal.code,
    );
    if (!hit) return;
    rows.current.get(hit.id)?.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(hit.id);
    const timer = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(timer);
  }, [reveal, products, addOpen, editing]);

  const countOf = (id: string) =>
    products.filter((p) => p.categoryId === id).length;
  const loose = products.filter(
    (p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId),
  ).length;

  const submitCategory = () => {
    const name = newCategory.trim();
    if (!name) return;
    if (categories.some((c) => c.name === name)) {
      setNotice(`分类「${name}」已存在`);
      return;
    }
    onAddCategory(name);
    setNewCategory("");
    setNotice("");
  };

  const commitRename = () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (!name) {
      setRenaming(null);
      return;
    }
    if (categories.some((c) => c.name === name && c.id !== renaming.id)) {
      setNotice(`分类「${name}」已存在`);
      setRenaming(null);
      return;
    }
    onRenameCategory(renaming.id, name);
    setRenaming(null);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={880}
      title="货架管理"
      subtitle={`${products.length} 件货物 · ${categories.length} 个分类${loose > 0 ? ` · ${loose} 件未分类` : ""}`}
      footer={
        <button className="btn btn-text" onClick={onClose}>
          关闭
        </button>
      }
    >
      <div className="t-label" style={{ opacity: 0.7, marginBottom: 8 }}>
        分类
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((c) =>
          renaming?.id === c.id ? (
            <span key={c.id} className="flex items-center gap-1">
              <input
                className="field"
                style={{ width: 160 }}
                value={renaming.name}
                autoFocus
                onChange={(e) => setRenaming({ id: c.id, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitRename();
                  if (e.key === "Escape") setRenaming(null);
                }}
              />
              <button className="icon-btn" onClick={commitRename} aria-label="保存分类名">
                <Check size={20} />
              </button>
              <button
                className="icon-btn"
                onClick={() => setRenaming(null)}
                aria-label="取消改名"
              >
                <X size={20} />
              </button>
            </span>
          ) : (
            <span key={c.id} className="chip chip-manage">
              <MarqueeText>{c.name}</MarqueeText>
              <span style={{ opacity: 0.6 }}>{countOf(c.id)}</span>
              {confirmCategory === c.id ? (
                <>
                  <span style={{ fontSize: 13, color: "var(--md-error)" }}>
                    删分类不删货
                  </span>
                  <button
                    className="icon-btn"
                    onClick={() => {
                      onDeleteCategory(c.id);
                      setConfirmCategory(null);
                    }}
                    aria-label="确认删除分类"
                  >
                    <Check size={20} />
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => setConfirmCategory(null)}
                    aria-label="取消删除分类"
                  >
                    <X size={20} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="icon-btn"
                    onClick={() => setRenaming({ id: c.id, name: c.name })}
                    aria-label="分类改名"
                  >
                    <Pencil size={20} />
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() => setConfirmCategory(c.id)}
                    aria-label="删除分类"
                  >
                    <Trash2 size={20} />
                  </button>
                </>
              )}
            </span>
          ),
        )}
        <div className="flex items-center gap-2" style={{ width: 300 }}>
          <input
            className="field"
            placeholder="新分类名称"
            value={newCategory}
            onChange={(e) => {
              setNewCategory(e.target.value);
              setNotice("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCategory();
            }}
          />
          <button className="btn" onClick={submitCategory} disabled={!newCategory.trim()}>
            新增分类
          </button>
        </div>
      </div>
      {categories.length === 0 && (
        <div className="muted" style={{ marginTop: 8 }}>
          还没建分类
        </div>
      )}
      {notice && (
        <div style={{ marginTop: 8, color: "var(--md-error)", fontWeight: 700 }}>
          {notice}
        </div>
      )}

      <div
        className="flex items-center justify-between"
        style={{ margin: "22px 0 10px" }}
      >
        <div className="t-label" style={{ opacity: 0.7 }}>
          货物
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-filled" onClick={() => setAddOpen(true)}>
            <Plus size={20} />
            添加货物
          </button>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="muted" style={{ padding: 24, textAlign: "center" }}>
          货架是空的
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {products.map((p) => {
            const discounted = p.basePrice !== undefined && p.price < p.basePrice;
            return (
              <div
                className={`shelf-row${flash === p.id ? " shelf-row-on" : ""}`}
                key={p.id}
                ref={(el) => {
                  if (el) rows.current.set(p.id, el);
                  else rows.current.delete(p.id);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="shelf-thumb" src={productImage(p.name, p.image)} alt="" />
                <div className="shelf-main">
                  <MarqueeText className="shelf-title">{p.name}</MarqueeText>
                  <MarqueeText className="muted">
                    {p.spec ?? "　"}
                    {p.barcode && (
                      <span style={{ marginLeft: 6, opacity: 0.8 }}>· {p.barcode}</span>
                    )}
                  </MarqueeText>
                </div>
                <MarqueeText className="t-price shelf-price">
                  {priceLabel(p.price)}
                  {discounted && (
                    <span
                      className="muted"
                      style={{ marginLeft: 6, fontSize: 12, textDecoration: "line-through" }}
                    >
                      {yuan(p.basePrice!)}
                    </span>
                  )}
                </MarqueeText>
                <select
                  className="field shelf-cat"
                  value={p.categoryId ?? ""}
                  onChange={(e) =>
                    onUpdateProduct({ ...p, categoryId: e.target.value || undefined })
                  }
                >
                  <option value="">未分类</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Tile
                  icon={Pencil}
                  label="编辑信息"
                  iconOnly
                  tone="neutral"
                  onClick={() => setEditing(p)}
                />
                {confirmProduct === p.id ? (
                  <>
                    <Tile
                      icon={Check}
                      label="确认删除"
                      iconOnly
                      tone="danger"
                      onClick={() => {
                        onDeleteProduct(p);
                        setConfirmProduct(null);
                      }}
                    />
                    <Tile
                      icon={X}
                      label="取消"
                      iconOnly
                      tone="neutral"
                      onClick={() => setConfirmProduct(null)}
                    />
                  </>
                ) : (
                  <Tile
                    icon={Trash2}
                    label="删除货物"
                    iconOnly
                    tone="danger"
                    onClick={() => setConfirmProduct(p.id)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <ProductEditDialog
        open={addOpen}
        product={null}
        categories={categories}
        copySources={others}
        onClose={() => setAddOpen(false)}
        onSave={(next) => {
          onAddProduct(next);
          setAddOpen(false);
        }}
        onCopyFrom={(src, picks) => {
          setAddOpen(false);
          onCopyFrom(src, picks);
        }}
      />
      <ProductEditDialog
        open={editing !== null}
        product={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSave={(next) => {
          onUpdateProduct(next);
          setEditing(null);
        }}
      />
    </Dialog>
  );
}
