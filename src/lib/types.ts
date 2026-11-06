export type PaymentMethod = "wechat" | "alipay" | "cash";

export interface Product {
  id: string;
  name: string;
  spec?: string;
  price: number;
  /** 首次促销前的原价，用于「恢复原价」 */
  basePrice?: number;
  /** 扫码枪识别用的条码 */
  barcode?: string;
  image: string;
}

export interface Activity {
  id: string;
  name: string;
  date: string;
  note?: string;
  /** 扫码识别开关：扫到/输完条码即加购；字段缺省视为开启 */
  scannerEnabled?: boolean;
  /** 扫码待命时窗口失焦是否压暗提示，默认开 */
  focusWatch?: boolean;
  products: Product[];
  createdAt: string;
}

export interface CartLine {
  productId: string;
  name: string;
  price: number;
  image: string;
  qty: number;
  /** 单次特殊价：不改动货架上的原价 */
  once?: boolean;
  /** 单次行对应的原商品 id，用于在选择区计数 */
  sourceId?: string;
  /** 加入购物车时的常规售价，用于划线对比 */
  listPrice?: number;
}

export interface SaleRecord {
  id: string;
  activityId: string;
  time: string;
  lines: CartLine[];
  count: number;
  total: number;
  payment: PaymentMethod;
  orderNo: string;
  /** 结账时手写的备注，跟着这一笔走 */
  note?: string;
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  wechat: "微信",
  alipay: "支付宝",
  cash: "现金",
};
