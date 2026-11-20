// 验证异步存储层：乐观更新、写入排队、配额失败时瘦身重试、结账前先落盘
import { resetHooks, setRerender, flushEffects, beginRender } from "./fake-react.mjs";

const store = new Map();
const warnings = [];

globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (budget !== null && v.length > budget) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      store.set(k, v);
    },
    removeItem: (k) => store.delete(k),
  },
  addEventListener: () => {},
};

let budget = null;

const { usePersistentState, writeSnapshot, retrySaves, onStorageWarning, saveStatus } =
  await import("../src/lib/storage.ts");

onStorageWarning((m) => warnings.push(m));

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

// 1) 基本写入与读回
{
  const get = mount("k1", []);
  await sleep();
  const [, update] = get();
  const status = await update([{ id: "a" }]);
  check("写入返回 saved", status === "saved", status);
  check("内容进了存储", JSON.stringify(JSON.parse(store.get("k1"))) === '[{"id":"a"}]');
}

// 2) 乐观更新：界面立刻拿到新值，落盘稍后
{
  const get = mount("k2", []);
  await sleep();
  const [, update] = get();
  const p = update([{ id: "b" }]);
  check("乐观更新立刻改内存值", get()[0][0].id === "b", JSON.stringify(get()[0]));
  await p;
  check("落盘后存储一致", JSON.parse(store.get("k2"))[0].id === "b");
}

// 3) 同一键的写按顺序排队，后写的最终赢
{
  const get = mount("k3", []);
  await sleep();
  const [, update] = get();
  const p1 = update([{ id: "1" }]);
  const p2 = update([{ id: "2" }]);
  await Promise.all([p1, p2]);
  check("排队后最终是最后一次写", JSON.parse(store.get("k3"))[0].id === "2");
}

// 4) 配额不够时瘦身重试，成功后状态回到 saved
{
  budget = 60;
  const get = mount("k4", [], { shrink: (v) => (v.length ? v.map((x) => ({ ...x, image: "" })) : null) });
  await sleep();
  const [, update] = get();
  const status = await update([{ id: "x", image: "data:image/png;base64,AAAA".repeat(20) }]);
  check("配额满时靠瘦身写进去了", status === "saved", status);
  check("瘦身提示出现", warnings.some((w) => w.includes("自动清掉部分商品图")));
  budget = null;
}

// 5) 瘦身也救不了时写失败，状态为 failed，可重试补写
{
  budget = 10;
  const get = mount("k5", [], { shrink: () => null });
  await sleep();
  const [, update] = get();
  const status = await update([{ id: "y" }]);
  check("写不下时状态 failed", status === "failed", status);
  check("失败提示出现", warnings.some((w) => w.includes("写入失败")));
  budget = null;
  const ok = await retrySaves();
  check("清出空间后重试补写成功", ok === true);
  check("重试后状态回到 saved", saveStatus("k5") === "saved");
}

// 6) writeSnapshot 走同一套语义
{
  const status = await writeSnapshot("k6", [{ id: "z" }]);
  check("writeSnapshot 返回 saved", status === "saved", status);
  check("writeSnapshot 落了盘", JSON.parse(store.get("k6"))[0].id === "z");
}

// 7) 挂载后的读不会盖掉挂载后发生的写
{
  store.set("k7", JSON.stringify([{ id: "old" }]));
  const get = mount("k7", []);
  const [, update] = get();
  const p = update([{ id: "new" }]);
  await p;
  await sleep();
  const [value] = get();
  check("读回来不会盖掉刚写的值", value[0].id === "new", JSON.stringify(value));
}
