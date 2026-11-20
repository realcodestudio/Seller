import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const fromRoot = (...parts: string[]) => path.join(repo, ...parts).replace(/\\/g, "/");

export default defineConfig({
  root: here,
  base: "./",
  // 图标这类静态素材只存一份，放在仓库根的 public/，网页版和桌面壳共用
  publicDir: fromRoot("public"),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^next\/link$/, replacement: fromRoot("desktop/shims/next-link.tsx") },
      {
        find: /^next\/navigation$/,
        replacement: fromRoot("desktop/shims/next-navigation.ts"),
      },
      { find: /^@\//, replacement: `${fromRoot("src")}/` },
    ],
  },
  // 桌面端不读仓库根目录的 postcss.config.mjs，避免 Tailwind 被处理两遍
  css: { postcss: { plugins: [] } },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  build: {
    outDir: fromRoot("dist-desktop"),
    emptyOutDir: true,
    target: "chrome110",
    chunkSizeWarningLimit: 1200,
  },
});
