import type { Metadata } from "next";
import SettingsProvider from "@/components/SettingsProvider";
import "./tailwind.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seller",
  description: "货品选择、购物车结账与售出记录",
  icons: { icon: "/logo.png" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <SettingsProvider>{children}</SettingsProvider>
      </body>
    </html>
  );
}
