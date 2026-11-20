// 验证桌面端后端：命令名/参数名要和 Rust 端对齐，写失败时不做配额瘦身
import { resetHooks, setRerender, flushEffects, beginRender } from "./fake-react.mjs";

const files = new Map();
const calls = [];
let failNext = false;

globalThis.window = {
  addEventListener: () => {},
  __TAURI__: {
    core: {
      invoke: async (cmd, args) => {
        calls.push({ cmd, args });
        if (cmd === "kv_get") {
          return files.has(args.key) ? files.get(args.key) : null;
        }
        if (cmd === "kv_set") {
          if (failNext) throw new Error("disk full");
          files.set(args.key, args.value);
          return null;
        }
        if (cmd === "kv_remove") {
          files.delete(args.key);
          return null;
        }
        if (cmd === "save_file") {
          files.set(`file:${args.filename}`, Buffer.from(args.base64, "base64"));
          return `C:\\导出\\${args.filename}`;
        }
        throw new Error(`Rust 端没有这个命令: ${cmd}`);
      },
    },
  },
};

const { isDesktop } = await import("../src/lib/desktop.ts");
const { kv } = await import("../src/lib/kv.ts");
const { writeSnapshot, usePersistentState } = await import("../src/lib/storage.ts");
const { saveBytes } = await import("../src/lib/download.ts");

let render = null;
setRerender(() => render?.());

function mount(key, initial, options) {
  resetHooks();
  let result = null;
  const run = () => {
    beginRender();
    result = usePersistentState(key, initial, options);
  };
  run();
  render = run;
  flushEffects();
  return () => result;
}

const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!ok) process.exitCode = 1;
};

// 1) 后端选择
check("识别为桌面端", isDesktop() === true);
check("后端是 desktop", kv().kind === "desktop", kv().kind);
check("桌面端没有配额上限", kv().quotaLimited === false);

// 2) 读写删的命令名与参数名（Rust 端就是按这几个名字注册的）
{
  calls.length = 0;
  await kv().write("sellers:activities", "[]");
  await kv().read("sellers:activities");
  await kv().remove("sellers:activities");
  check(
    "命令名与参数名对得上",
    JSON.stringify(calls) ===
      JSON.stringify([
        { cmd: "kv_set", args: { key: "sellers:activities", value: "[]" } },
        { cmd: "kv_get", args: { key: "sellers:activities" } },
        { cmd: "kv_remove", args: { key: "sellers:activities" } },
      ]),
    JSON.stringify(calls),
  );
}

// 3) 存储层直接落到文件后端
{
  const status = await writeSnapshot("sellers:records", [{ id: "r1" }]);
  check("writeSnapshot 走桌面后端", status === "saved", status);
  check("内容确实写进文件", files.get("sellers:records") === '[{"id":"r1"}]');
}

// 4) hook 读回来的也是文件内容
{
  const get = mount("sellers:records", [], { shrink: () => null });
  await sleep();
  check("hook 从文件读回数据", JSON.stringify(get()[0]) === '[{"id":"r1"}]');
}

// 5) 写失败时不做瘦身重试（那是浏览器配额才有的机制）
{
  failNext = true;
  const get = mount("sellers:activities", [], { shrink: (v) => (v.length ? [] : null) });
  await sleep();
  const [, update] = get();
  calls.length = 0;
  const status = await update([{ id: "a1" }, { id: "a2" }]);
  check("写失败返回 failed", status === "failed", status);
  check("只试一次，不瘦身", calls.filter((c) => c.cmd === "kv_set").length === 1, String(calls.length));
  failNext = false;
}

// 6) 导出走系统保存框
{
  calls.length = 0;
  const bytes = new Uint8Array([1, 2, 3, 250, 0, 255]);
  const saved = await saveBytes("售出记录-2026-11-07.xlsx", bytes, "application/octet-stream");
  const call = calls.find((c) => c.cmd === "save_file");
  check("调用 save_file", Boolean(call), JSON.stringify(calls));
  check("参数名是 filename/base64", Boolean(call?.args.filename) && Boolean(call?.args.base64));
  check(
    "字节原样送达",
    Buffer.compare(files.get("file:售出记录-2026-11-07.xlsx"), Buffer.from(bytes)) === 0,
  );
  check("返回用户选的路径", saved === "C:\\导出\\售出记录-2026-11-07.xlsx", String(saved));
}

// 7) 用户取消保存
{
  globalThis.window.__TAURI__.core.invoke = async (cmd, args) => {
    calls.push({ cmd, args });
    return null;
  };
  const saved = await saveBytes("a.json", new Uint8Array([1]), "application/json");
  check("取消时返回 null", saved === null, String(saved));
}
