"use client";

import { useEffect, useRef, useState } from "react";

const KEEP = 48; // 缓冲区最多留多少个字符
const MIN_MATCH = 6; // 短于这个长度的条码不参与自动匹配，避免误触发

/**
 * 全天候待机识别：不管焦点在哪（搜索框、备注都一样），
 * 只要收到的字符流里包含货架上某个条码，立刻入购物车，不要求回车结束。
 * 连续扫多个码、条码前后带杂字符都能识别。Esc 或回车清空缓冲，退格回删。
 * 返回值是当前缓冲，界面上可据此提示「正在接收条码」。
 * 扫码枪模式关掉时仍然监听字符流，但不加购、不显示缓冲，只走 onBlocked 提示一声，
 * 免得「设了条码却怎么输都没反应」变成查不出来的哑故障。
 */
export function useBarcodeScanner(
  enabled: boolean,
  codes: string[],
  onScan: (code: string) => void,
  onBlocked?: (code: string) => void,
): string {
  const buffer = useRef("");
  const [shown, setShown] = useState("");
  const callback = useRef(onScan);
  callback.current = onScan;
  const blocked = useRef(onBlocked);
  blocked.current = onBlocked;
  const known = useRef(codes);
  known.current = codes;

  useEffect(() => {
    const push = (value: string) => {
      buffer.current = value.slice(-KEEP);
      setShown(enabled ? buffer.current : "");
    };

    if (!enabled) push("");

    const match = () => {
      const raw = buffer.current;
      const stream = raw.toLowerCase();
      let end = -1;
      let length = 0;
      for (const code of known.current) {
        if (code.length < MIN_MATCH) continue;
        const at = stream.lastIndexOf(code.toLowerCase());
        if (at < 0) continue;
        const stop = at + code.length;
        // 取最靠后的那段；同样靠后时取更长（更精确）的条码
        if (stop > end || (stop === end && code.length > length)) {
          end = stop;
          length = code.length;
        }
      }
      if (end < 0) return;
      const code = raw.slice(end - length, end);
      push(raw.slice(end)); // 已识别的部分消费掉，尾巴留给下一次
      if (enabled) callback.current(code);
      else blocked.current?.(code);
    };

    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter" || e.key === "Escape") {
        push("");
        return;
      }
      if (e.key === "Backspace") {
        push(buffer.current.slice(0, -1));
        return;
      }
      // 英文、数字、符号照单全收（ASCII 可见字符），只跳过多字符功能键、空格和中文输入
      if (!/^[!-~]$/.test(e.key)) return;
      push(buffer.current + e.key);
      match();
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);

  return shown;
}
