import { createRoot } from "react-dom/client";
import SettingsProvider from "../src/components/SettingsProvider";
import { isDesktop } from "@/lib/desktop";
import "./styles.css";
import TitleBar from "./TitleBar";
import { HashRouter, RouteView } from "./router";

const container = document.getElementById("root");
if (!container) throw new Error("缺少 #root 容器");

/** 先给 <html> 定好有没有标题栏，免得第一帧内容被往下顶 */
const decorated = isDesktop();
if (decorated) document.documentElement.classList.add("has-titlebar");

createRoot(container).render(
  <SettingsProvider>
    {decorated && <TitleBar />}
    <HashRouter>
      <RouteView />
    </HashRouter>
  </SettingsProvider>,
);
