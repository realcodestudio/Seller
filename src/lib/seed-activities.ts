import type { Activity } from "./types";

export const SEED_ACTIVITIES: Activity[] = [
  {
    id: "a-demo-1",
    name: "校园春季运动会",
    date: "2026-11-08",
    note: "操场东侧小卖部",
    scannerEnabled: true,
    createdAt: "2026-11-01T09:00:00.000Z",
    products: [
      { id: "p01", name: "农夫山泉饮用天然水", spec: "550ml", price: 2, barcode: "6921168500909", image: "" },
      { id: "p02", name: "可口可乐", spec: "330ml 罐装", price: 3, barcode: "6928804010300", image: "" },
      { id: "p03", name: "康师傅红烧牛肉面", spec: "袋装", price: 4.5, barcode: "6920152400630", image: "" },
      { id: "p04", name: "乐事薯片原味", spec: "70g", price: 7.5, barcode: "6924766611112", image: "" },
      { id: "p05", name: "旺仔牛奶", spec: "245ml", price: 5, barcode: "6910019000106", image: "" },
      { id: "p06", name: "奥利奥夹心饼干", spec: "97g", price: 6, barcode: "6901668004104", image: "" },
      { id: "p07", name: "东鹏特饮", spec: "500ml", price: 5, barcode: "6934567890123", image: "" },
      { id: "p08", name: "洽洽香瓜子", spec: "108g", price: 8.5, barcode: "6902933660158", image: "" },
      { id: "p09", name: "统一冰红茶", spec: "500ml", price: 4, barcode: "6925303760163", image: "" },
      { id: "p10", name: "双汇玉米热狗肠", spec: "40g", price: 2.5, barcode: "6902890211018", image: "" },
    ],
  },
  {
    id: "a-demo-2",
    name: "社区周末市集",
    date: "2026-11-15",
    note: "3 号摊位",
    createdAt: "2026-11-03T09:00:00.000Z",
    products: [
      { id: "p01", name: "冰镇柠檬茶", spec: "500ml", price: 6, barcode: "6901234567805", image: "" },
      { id: "p02", name: "手冲咖啡", spec: "杯", price: 12, barcode: "6901234567812", image: "" },
      { id: "p03", name: "烤肠", spec: "根", price: 5, barcode: "6901234567829", image: "" },
      { id: "p04", name: "爆米花", spec: "桶", price: 8, barcode: "6901234567836", image: "" },
    ],
  },
];
