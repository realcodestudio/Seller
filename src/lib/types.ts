export type PaymentMethod = "wechat" | "alipay" | "cash";

/** 货架上的一页分类，只在所属活动里有效 */
export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  spec?: string;
  price: number;
  /** 首次促销前的原价，用于「恢复原价」 */
  basePrice?: number;
  /** 扫码枪识别用的条码 */
  barcode?: string;
  /** 本场进货件数；留空表示这件货不计库存，界面不提示、加购也不拦 */
  stock?: number;
  image: string;
  /** 所属分类，留空就是未分类 */
  categoryId?: string;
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
  /** 暂时休息：只暂停加购与结账，购物车和已成交记录原样留着 */
  paused?: boolean;
  /** 整场结束：不再收单，只能查看总结与导出 */
  ended?: boolean;
  /** 活动列表卡片顶部的横幅图，data URL */
  cover?: string;
  /** 空车时顾客屏轮播的宣传图，按顺序播，全是 data URL */
  promos?: string[];
  /** 最近一次进入这场活动的时间，列表据此把它置顶 */
  lastUsedAt?: string;
  /** 货架顶部的分类页签；老活动没建过分类时就是空 */
  categories?: Category[];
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

/** 整单优惠的规则：打折按折扣率算，抹零把尾数砍掉，一口价直接定应收 */
export type DiscountRule =
  | { kind: "rate"; rate: number }
  | { kind: "drop"; to: "yuan" | "jiao" }
  | { kind: "price"; due: number };

/** 结账时定格的优惠，只记减掉多少，不改各行单价 */
export interface OrderDiscount {
  /** 优惠前合计 */
  base: number;
  /** 减掉的钱 */
  off: number;
  /** 界面上的说法，例如 9折、抹到元、一口价 ¥30 */
  label: string;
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
  /** 支付平台（微信/支付宝）的交易单号，现金或没核对时留空 */
  payNo?: string;
  /** 现金收款：顾客递来的纸币与找零，忽略找钱时不写 */
  cash?: { given: number; change: number };
  /** 审计核对结果：缺省表示还没核过 */
  audit?: "ok" | "bad";
  /** 整单优惠（打折或抹零），没减钱就不写 */
  disc?: OrderDiscount;
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  wechat: "微信",
  alipay: "支付宝",
  cash: "现金",
};

/** 角标配色跟平台走：微信绿、支付宝蓝、现金红，样式在 globals.css */
export const PAYMENT_BADGES: Record<PaymentMethod, string> = {
  wechat: "badge-wechat",
  alipay: "badge-alipay",
  cash: "badge-cash",
};

/** 核对结果文案：字段缺省表示还没核过 */
export const auditLabel = (audit?: "ok" | "bad") =>
  audit === "ok" ? "已核对" : audit === "bad" ? "异常" : "待核";
