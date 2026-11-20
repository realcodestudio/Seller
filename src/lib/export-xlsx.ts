import {
  auditLabel,
  PAYMENT_LABELS,
  type Activity,
  type CartLine,
  type PaymentMethod,
  type Product,
  type SaleRecord,
} from "./types";
import { datedFileName, saveBytes } from "./download";
import { stockFlag, stockLines, stockNote, type StockLine } from "./stock";
import { buildZip } from "./zip";

const encoder = new TextEncoder();
const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

const HEADER_LABELS = [
  "订单号",
  "时间",
  "商品明细",
  "总件数",
  "付款方式",
  "原价合计",
  "整单优惠",
  "实收金额",
  "备注",
  "支付单号",
  "审计状态",
];
const WIDTHS = [20, 20, 52, 9, 12, 12, 12, 12, 60, 26, 12];
const LAST_COL = "K";

// 第二个工作表：库存结存，补货看这张
const STOCK_HEADERS = ["商品", "进货件数", "已售件数", "结存件数", "状态"];
const STOCK_WIDTHS = [30, 12, 12, 12, 16];
const STOCK_LAST_COL = "E";

// 样式编号，对应下面 styles.xml 里的 cellXfs
const STYLE_HEADER = 1;
const STYLE_TITLE = 2;
const STYLE_MONEY = 3;
const STYLE_TOTAL_NUMBER = 4;
const STYLE_TOTAL_TEXT = 5;
const STYLE_PAY_WECHAT = 6;
const STYLE_PAY_ALIPAY = 7;
const STYLE_PAY_CASH = 8;
const STYLE_AUDIT_OK = 9;
const STYLE_AUDIT_PENDING = 10;
const STYLE_AUDIT_BAD = 11;
const STYLE_BOLD = 12;
const STYLE_TOTAL_INT = 13;

const PAYMENT_STYLES: Record<PaymentMethod, number> = {
  wechat: STYLE_PAY_WECHAT,
  alipay: STYLE_PAY_ALIPAY,
  cash: STYLE_PAY_CASH,
};
const AUDIT_STYLES = { ok: STYLE_AUDIT_OK, bad: STYLE_AUDIT_BAD } as const;

/** 每列各自的样式：付款方式按平台着色，审计状态按核对结果着色 */
function styleFor(index: number, record: SaleRecord): number {
  // 原价 / 优惠 / 实收三列都是钱
  if (index >= 5 && index <= 7) return STYLE_MONEY;
  if (index === 4) return PAYMENT_STYLES[record.payment];
  if (index === 10) return record.audit ? AUDIT_STYLES[record.audit] : STYLE_AUDIT_PENDING;
  return 0;
}

const xml = (text: string) =>
  encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n${text}`);
const esc = (text: string) =>
  text.replace(/[&<>"]/g, (c) => XML_ESCAPES[c]).replace(/[\u0000-\u0008]/g, "");
const col = (index: number) => String.fromCharCode(65 + index);
const money = (value: number) => (Math.round(value * 100) / 100).toFixed(2);

function cell(row: number, index: number, value: string | number, style = 0): string {
  const ref = `${col(index)}${row}`;
  const s = style ? ` s="${style}"` : "";
  if (typeof value === "number") return `<c r="${ref}"${s}><v>${value}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
}

const productOf = (products: Product[], line: CartLine) =>
  products.find((p) => p.id === (line.sourceId ?? line.productId));

/** 单次价、打折这类非常规成交写进备注，方便对账 */
function lineNotes(line: CartLine, product?: Product): string[] {
  const notes: string[] = [];
  const shelf = product?.price ?? line.price;
  if (product?.basePrice !== undefined && product.basePrice > shelf + 0.004) {
    notes.push(`打折 ${money(product.basePrice)}→${money(shelf)}`);
  }
  if (line.once) {
    if (line.listPrice === undefined || Math.abs(line.listPrice - line.price) > 0.004) {
      notes.push(
        line.listPrice === undefined
          ? `单次价 ${money(line.price)}`
          : `单次价 ${money(line.listPrice)}→${money(line.price)}`,
      );
    }
  } else if (product && Math.abs(product.price - line.price) > 0.004) {
    notes.push(`结算价 ${money(line.price)}（货架价 ${money(product.price)}）`);
  }
  return notes;
}

/** 一条订单里可能出现同款商品的多行，按「商品：说明」去重后串起来 */
/** 备注列：先写收银员手写的备注，再补系统算出的打折 / 单次价差异 */
function recordNote(products: Product[], record: SaleRecord): string {
  const notes = new Set<string>();
  if (record.note) notes.add(record.note);
  if (record.cash) {
    notes.add(
      `现金收款 ${money(record.cash.given)}，找零 ${money(record.cash.change)}`,
    );
  }
  if (record.disc) {
    notes.add(`整单优惠 ${record.disc.label}，减 ${money(record.disc.off)}`);
  }
  record.lines.forEach((line) => {
    lineNotes(line, productOf(products, line)).forEach((note) =>
      notes.add(`${line.name}：${note}`),
    );
  });
  return [...notes].join("；");
}

/** 卖超标红、售罄标黄，其余状态只写字不写色 */
function stockStatus(line: StockLine): { text: string; style: number } {
  const flag = stockFlag(line);
  return {
    text: stockNote(line),
    style: flag === "over" ? STYLE_AUDIT_BAD : flag === "sold-out" ? STYLE_AUDIT_PENDING : 0,
  };
}

/** 库存结存工作表：进货 / 已售 / 结存，没录进货件数的留空 */
function buildStockSheet(title: string, products: Product[], records: SaleRecord[]): string {
  const lines = stockLines(products, records);
  const rows: string[] = [
    `<row r="1" ht="30" customHeight="1">${cell(1, 0, `${title} · 库存结存`, STYLE_TITLE)}</row>`,
    `<row r="2">${STOCK_HEADERS.map((h, i) => cell(2, i, h, STYLE_HEADER)).join("")}</row>`,
  ];

  lines.forEach((line, i) => {
    const rowNo = i + 3;
    const status = stockStatus(line);
    rows.push(
      `<row r="${rowNo}">` +
        cell(rowNo, 0, line.name) +
        cell(rowNo, 1, line.view.tracked ? line.view.left + line.view.sold : "") +
        cell(rowNo, 2, line.view.sold) +
        cell(rowNo, 3, line.view.tracked ? line.view.left : "", STYLE_BOLD) +
        cell(rowNo, 4, status.text, status.style) +
        `</row>`,
    );
  });

  if (lines.length === 0)
    return `<worksheet xmlns="${MAIN_NS}"><sheetData>${rows.join("")}${
      cell(3, 0, "没有进货件数，也没有已售商品")
    }</sheetData><mergeCells count="1"><mergeCell ref="A1:${STOCK_LAST_COL}1"/></mergeCells></worksheet>`;

  const tracked = lines.filter((l) => l.view.tracked);
  const totalRow = lines.length + 3;
  const sum = (list: StockLine[], pick: (l: StockLine) => number) =>
    list.reduce((acc, l) => acc + pick(l), 0);
  rows.push(
    `<row r="${totalRow}" ht="26" customHeight="1">` +
      cell(totalRow, 0, `合计（${lines.length} 件商品）`, STYLE_TOTAL_TEXT) +
      cell(totalRow, 1, sum(tracked, (l) => l.view.left + l.view.sold), STYLE_TOTAL_INT) +
      cell(totalRow, 2, sum(lines, (l) => l.view.sold), STYLE_TOTAL_INT) +
      cell(totalRow, 3, sum(tracked, (l) => l.view.left), STYLE_TOTAL_INT) +
      `</row>`,
  );

  return (
    `<worksheet xmlns="${MAIN_NS}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${STOCK_WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    `<mergeCells count="1"><mergeCell ref="A1:${STOCK_LAST_COL}1"/></mergeCells>` +
    `</worksheet>`
  );
}

/** 记录表转 xlsx 字节；第一张是按笔的售出记录，第二张是进货/已售/结存 */
export function buildRecordsWorkbook(
  activity: Pick<Activity, "name" | "products"> | undefined,
  records: SaleRecord[],
): Uint8Array {
  const products = activity?.products ?? [];
  const title = (activity?.name ?? "售出记录").trim() || "售出记录";
  const safeSheet = esc(title.replace(/[\\/:*?[\]]/g, "_").slice(0, 31));

  const rows: string[] = [
    `<row r="1" ht="30" customHeight="1">${cell(1, 0, title, STYLE_TITLE)}</row>`,
    `<row r="2">${HEADER_LABELS.map((h, i) => cell(2, i, h, STYLE_HEADER)).join("")}</row>`,
  ];

  records.forEach((r, index) => {
    const rowNo = index + 3;
    const detail = r.lines.map((l) => `${l.name} ${money(l.price)}×${l.qty}`).join(" | ");
    const note = recordNote(products, r);
    const values: (string | number)[] = [
      r.orderNo,
      new Date(r.time).toLocaleString("zh-CN"),
      detail,
      r.count,
      PAYMENT_LABELS[r.payment],
      r.disc ? r.disc.base : r.total,
      r.disc?.off ?? 0,
      r.total,
      note,
      // 单号一律按文本写，否则 Excel 会把长数字转成 1.23E+20
      r.payNo ?? "",
      auditLabel(r.audit),
    ];
    rows.push(
      `<row r="${rowNo}">${values
        .map((v, i) => cell(rowNo, i, v, styleFor(i, r)))
        .join("")}</row>`,
    );
  });

  const totalRow = records.length + 3;
  const pieces = records.reduce((sum, r) => sum + r.count, 0);
  const round = (value: number) => Math.round(value * 100) / 100;
  const revenue = round(records.reduce((sum, r) => sum + r.total, 0));
  const knocked = round(records.reduce((sum, r) => sum + (r.disc?.off ?? 0), 0));
  rows.push(
    `<row r="${totalRow}" ht="26" customHeight="1">` +
      cell(totalRow, 0, `总计（售出总件数 / 总营销额，共 ${records.length} 笔）`, STYLE_TOTAL_TEXT) +
      cell(totalRow, 3, pieces, STYLE_TOTAL_INT) +
      cell(totalRow, 5, round(revenue + knocked), STYLE_TOTAL_NUMBER) +
      cell(totalRow, 6, knocked, STYLE_TOTAL_NUMBER) +
      cell(totalRow, 7, revenue, STYLE_TOTAL_NUMBER) +
      `</row>`,
  );

  const sheet =
    `<worksheet xmlns="${MAIN_NS}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${rows.join("")}</sheetData>` +
    `<mergeCells count="2">` +
    `<mergeCell ref="A1:${LAST_COL}1"/>` +
    `<mergeCell ref="A${totalRow}:C${totalRow}"/>` +
    `</mergeCells>` +
    `</worksheet>`;

  const styles =
    `<styleSheet xmlns="${MAIN_NS}">` +
    `<fonts count="3">` +
    `<font><sz val="11"/><name val="等线"/></font>` +
    `<font><b/><sz val="11"/><name val="等线"/></font>` +
    `<font><b/><sz val="16"/><color rgb="FF1D1B20"/><name val="等线"/></font>` +
    `</fonts>` +
    `<fills count="9">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFEDE6DF"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFC6E0B4"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFBDD7EE"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF8CBAD"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF00B050"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="1"><border/></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="14">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
    `<xf numFmtId="4" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="7" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="8" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  const workbook =
    `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
    `<sheets>` +
    `<sheet name="${safeSheet}" sheetId="1" r:id="rId1"/>` +
    `<sheet name="库存结存" sheetId="2" r:id="rId3"/>` +
    `</sheets>` +
    `</workbook>`;

  return buildZip(
    [
      {
        name: "[Content_Types].xml",
        data: xml(
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
            `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
            `<Default Extension="xml" ContentType="application/xml"/>` +
            `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
            `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
            `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
            `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
            `</Types>`,
        ),
      },
      {
        name: "_rels/.rels",
        data: xml(
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
            `<Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/>` +
            `</Relationships>`,
        ),
      },
      { name: "xl/workbook.xml", data: xml(workbook) },
      {
        name: "xl/_rels/workbook.xml.rels",
        data: xml(
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
            `<Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/>` +
            `<Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/>` +
            `<Relationship Id="rId3" Type="${REL_NS}/worksheet" Target="worksheets/sheet2.xml"/>` +
            `</Relationships>`,
        ),
      },
      { name: "xl/styles.xml", data: xml(styles) },
      { name: "xl/worksheets/sheet1.xml", data: xml(sheet) },
      { name: "xl/worksheets/sheet2.xml", data: xml(buildStockSheet(title, products, records)) },
    ],
    new Date(),
  );
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function downloadRecordsXlsx(
  activity: Pick<Activity, "name" | "date" | "products"> | undefined,
  records: SaleRecord[],
): Promise<string | null> {
  const fileName = `${datedFileName(activity?.name, activity?.date, "售出记录")}.xlsx`;
  return saveBytes(fileName, buildRecordsWorkbook(activity, records), XLSX_MIME);
}
