const PALETTE: [string, string][] = [
  ["#3fa9f5", "#0f6bb8"],
  ["#ff5a5a", "#b01111"],
  ["#ff9a3d", "#c85b00"],
  ["#ffd23f", "#c99000"],
  ["#ff7a9c", "#c23a63"],
  ["#8d6cf0", "#4b2fa8"],
  ["#5ad1a0", "#128a63"],
  ["#c98a4b", "#7d4a12"],
  ["#f7b733", "#d1490b"],
  ["#f6a26b", "#c05a2a"],
];

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );
}

/** 商品没有配图时，用名称生成一张占位图（data URI，不占存储） */
export function productImage(name: string, custom?: string): string {
  if (custom) return custom;
  const [c1, c2] = PALETTE[hash(name) % PALETTE.length];
  const label = escapeXml(name.slice(0, 4));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
<rect width="200" height="200" rx="18" fill="url(#g)"/>
<g opacity="0.22" fill="#fff"><rect x="26" y="26" width="148" height="120" rx="14"/><rect x="26" y="152" width="148" height="22" rx="11"/></g>
<text x="100" y="112" font-size="34" font-weight="bold" fill="#fff" text-anchor="middle" font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif">${label}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** 活动没设头图时，按名称+日期生成的 4:3 横幅底图（SVG，铺满卡片也不糊） */
export function activityCover(name: string, date = ""): string {
  const seed = hash(`${name}|${date}`);
  const [c1, c2] = PALETTE[seed % PALETTE.length];
  const blobs = [0, 1, 2].map((i) => {
    const s = hash(`${name}#${i}#${date}`);
    return { cx: 30 + (s % 260), cy: 24 + ((s >>> 9) % 190), r: 44 + ((s >>> 18) % 62) };
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
<rect width="320" height="240" fill="url(#g)"/>
<g fill="#fff">${blobs.map((b) => `<circle cx="${b.cx}" cy="${b.cy}" r="${b.r}" opacity="0.14"/>`).join("")}</g>
<rect x="0" y="${150 + (seed % 40)}" width="320" height="90" fill="#000" opacity="0.1"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
