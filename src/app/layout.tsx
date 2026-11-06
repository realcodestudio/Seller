import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seller",
  description: "货品选择、购物车结账与售出记录",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
