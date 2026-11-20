import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";

/**
 * 自绘标题栏。原生那条走系统配色，跟界面不搭；decorations 关掉后由这条顶上。
 * 拖拽与双击最大化由 Tauri 注入的脚本处理，它只认事件落点元素身上的
 * data-tauri-drag-region，所以文字和图片要各自带上，按钮反而不能带。
 */
export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    void win.isMaximized().then(setMaximized);
    const resized = win.onResized(async () => setMaximized(await win.isMaximized()));
    return () => void resized.then((off) => off());
  }, []);

  return (
    <div className="titlebar" data-tauri-drag-region>
      <div className="titlebar-name" data-tauri-drag-region>
        <img src="/logo.png" alt="" width={22} height={22} data-tauri-drag-region />
        <span data-tauri-drag-region>Seller</span>
      </div>
      <div className="titlebar-buttons">
        <button
          type="button"
          className="titlebar-btn"
          aria-label="最小化"
          title="最小化"
          onClick={() => void getCurrentWindow().minimize()}
        >
          <Minus size={16} strokeWidth={1.6} />
        </button>
        <button
          type="button"
          className="titlebar-btn"
          aria-label={maximized ? "还原窗口" : "最大化"}
          title={maximized ? "还原窗口" : "最大化"}
          onClick={() => void getCurrentWindow().toggleMaximize()}
        >
          {maximized ? (
            <Copy size={15} strokeWidth={1.6} />
          ) : (
            <Square size={13} strokeWidth={1.6} />
          )}
        </button>
        <button
          type="button"
          className="titlebar-btn titlebar-close"
          aria-label="关闭窗口"
          title="关闭窗口"
          onClick={() => void getCurrentWindow().close()}
        >
          <X size={16} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}
