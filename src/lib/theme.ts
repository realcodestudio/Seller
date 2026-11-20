/** 主题强调色：一个色号推出一整套 MD3 角色，改一次全站跟着换 */

export const DEFAULT_ACCENT = "#6750a4";

export const ACCENT_PRESETS = [
  { name: "紫", value: "#6750a4" },
  { name: "靛蓝", value: "#4355b9" },
  { name: "海蓝", value: "#0061a4" },
  { name: "青", value: "#00696e" },
  { name: "绿", value: "#3f6939" },
  { name: "金", value: "#7a5900" },
  { name: "橙", value: "#8d4f2b" },
  { name: "粉", value: "#a0436b" },
] as const;

type Rgb = { r: number; g: number; b: number };

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** CSS 里用 hsl 分量写法，省掉一遍 hex 转换，color-mix 也照吃不误 */
const tone = (h: number, s: number, l: number) =>
  `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(clamp(s))}% ${Math.round(clamp(l))}%)`;

function hexToRgb(hex: string): Rgb {
  const body = hex.slice(1);
  const full = body.length === 3 ? body.split("").map((c) => c + c).join("") : body;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHsl({ r, g, b }: Rgb) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const light = (max + min) / 2;
  const delta = max - min;
  if (!delta) return { h: 0, s: 0, l: light * 100 };
  const sat = delta / (1 - Math.abs(2 * light - 1));
  const hue =
    max === rn
      ? 60 * (((gn - bn) / delta) % 6)
      : max === gn
        ? 60 * ((bn - rn) / delta + 2)
        : 60 * ((rn - gn) / delta + 4);
  return { h: (hue + 360) % 360, s: clamp(sat * 100), l: clamp(light * 100) };
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sn = clamp(s) / 100;
  const ln = clamp(l) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) =>
    ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return {
    r: Math.round(f(0) * 255),
    g: Math.round(f(8) * 255),
    b: Math.round(f(4) * 255),
  };
}

function luminance({ r, g, b }: Rgb) {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** 色号统一成小写六位；不合法就回落到默认紫 */
export function normalizeAccent(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_ACCENT;
  const text = value.trim().toLowerCase();
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(text)) return DEFAULT_ACCENT;
  const body = text.slice(1);
  return `#${body.length === 3 ? body.split("").map((c) => c + c).join("") : body}`;
}

/** 主色明度锁在能同时压住白字和黑字的带子里，太浅的自选色只取它的色相 */
const PRIMARY_LIGHTNESS = [30, 56] as const;

export function tokensFor(accent: string): Record<string, string> {
  const { h, s, l } = rgbToHsl(hexToRgb(normalizeAccent(accent)));
  const primaryS = Math.max(s, 22);
  const primaryL = Math.min(PRIMARY_LIGHTNESS[1], Math.max(PRIMARY_LIGHTNESS[0], l));
  const neutralS = s * 0.25;
  const containerS = Math.max(s, 45);
  const tertiaryH = h + 60;
  const tertiaryS = Math.max(s * 0.8, 30);

  return {
    "--md-primary": tone(h, primaryS, primaryL),
    "--md-on-primary":
      luminance(hslToRgb(h, primaryS, primaryL)) > 0.4
        ? tone(h, primaryS * 0.6, 12)
        : "#ffffff",
    "--md-primary-container": tone(h, containerS, 92),
    "--md-on-primary-container": tone(h, containerS, 18),

    "--md-secondary": tone(h, s * 0.35, 45),
    "--md-secondary-container": tone(h, Math.max(s * 0.4, 22), 90),
    "--md-on-secondary-container": tone(h, Math.max(s * 0.4, 22), 18),

    "--md-tertiary": tone(tertiaryH, tertiaryS, 42),
    "--md-tertiary-container": tone(tertiaryH, tertiaryS, 90),
    "--md-on-tertiary-container": tone(tertiaryH, tertiaryS, 18),

    // 中性色只跟着色相轻染，明度阶梯保持原样，读起来才不像换了个应用
    "--md-surface": tone(h, neutralS, 98),
    "--md-surface-dim": tone(h, neutralS, 84),
    "--md-surface-container-low": tone(h, neutralS, 96),
    "--md-surface-container": tone(h, neutralS, 94),
    "--md-surface-container-high": tone(h, neutralS, 91),
    "--md-surface-container-highest": tone(h, neutralS, 89),
    "--md-on-surface": tone(h, neutralS, 12),
    "--md-on-surface-variant": tone(h, neutralS, 32),
    "--md-outline": tone(h, neutralS, 45),
    "--md-outline-variant": tone(h, neutralS, 82),
  };
}
