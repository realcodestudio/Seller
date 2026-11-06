import { PAYMENT_LABELS, type Activity, type CartLine, type Product, type SaleRecord } from "./types";
import { datedFileName, saveBytes } from "./download";
import { buildZip } from "./zip";

const encoder = new TextEncoder();
const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

const HEADER_LABELS = ["订单号", "时间", "商品明细", "总件数", "付款方式", "金额", "备注"];
const WIDTHS = [20, 20, 52, 9, 10, 12, 60];
const LAST_COL = "G";

// 样式编号，对应下面 styles.xml 里的 cellXfs
const STYLE_HEADER = 1;
const STYLE_TITLE = 2;
const STYLE_MONEY = 3;
const STYLE_TOTAL_NUMBER = 4;
const STYLE_TOTAL_TEXT = 5;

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
  record.lines.forEach((line) => {
    lineNotes(line, productOf(products, line)).forEach((note) =>
      notes.add(`${line.name}：${note}`),
    );
  });
  return [...notes].join("；");
}

/** 记录表转 xlsx 字节；表头是活动名，表尾是全场合计 */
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
      r.total,
      note,
    ];
    rows.push(
      `<row r="${rowNo}">${values
        .map((v, i) => cell(rowNo, i, v, i === 5 ? STYLE_MONEY : 0))
        .join("")}</row>`,
    );
  });

  const totalRow = records.length + 3;
  const pieces = records.reduce((sum, r) => sum + r.count, 0);
  const revenue = Math.round(records.reduce((sum, r) => sum + r.total, 0) * 100) / 100;
  rows.push(
    `<row r="${totalRow}" ht="26" customHeight="1">` +
      cell(totalRow, 0, `总计（售出总件数 / 总营销额，共 ${records.length} 笔）`, STYLE_TOTAL_TEXT) +
      cell(totalRow, 3, pieces, STYLE_TOTAL_NUMBER) +
      cell(totalRow, 5, revenue, STYLE_TOTAL_NUMBER) +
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
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFEDE6DF"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="1"><border/></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="6">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
    `<xf numFmtId="4" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  const workbook =
    `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
    `<sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets>` +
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
            `</Relationships>`,
        ),
      },
      { name: "xl/styles.xml", data: xml(styles) },
      { name: "xl/worksheets/sheet1.xml", data: xml(sheet) },
    ],
    new Date(),
  );
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function downloadRecordsXlsx(
  activity: Pick<Activity, "name" | "date" | "products"> | undefined,
  records: SaleRecord[],
) {
  const fileName = `${datedFileName(activity?.name, activity?.date, "售出记录")}.xlsx`;
  return saveBytes(fileName, buildRecordsWorkbook(activity, records), XLSX_MIME);
}
