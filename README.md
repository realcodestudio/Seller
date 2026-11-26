# Seller 售货记录

给摆摊、漫展、快闪这类一次性活动用的触屏售货记录本。一台触屏当收银机，可选一块平板当顾客屏，
所有数据只落在这台机器上，没有后端、没有云同步。

一场活动一套货、一套价、一套分类；卖完出报表，凭「导出预设」在机器之间搬家。

## 两种跑法

网页预览（改界面日常用这个）：

```bash
npm install
npm run dev          # http://localhost:3000
```

桌面版（要装 Rust 工具链，Windows）：

```bash
npm run tauri dev    # 前端走 vite，窗口里是 desktop/ 那套入口
npm run tauri:build  # 出安装包，产物在 src-tauri/target/release/bundle/msi/
```

同一份业务代码跑在两个外壳里：网页版数据进浏览器 `localStorage`，桌面版数据进
`%APPDATA%\com.sellers.desktop\kv\`。两者互不相通，要挪数据用预设导出/导入。

## 命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Next 15 开发服务器，只有网页路由 |
| `npm run desktop:dev` | 单独起 vite（`127.0.0.1:5173`），一般由 `tauri dev` 自己拉 |
| `npm run desktop:build` | 桌面外壳打包到 `dist-desktop/` |
| `npm run tauri dev` / `npm run tauri:build` | 桌面版开发与打包 |
| `npx tsc --noEmit` | 类型检查，改完就跑这个 |

## 目录

```
src/app/page.tsx              活动列表：新建、进入、导出/导入预设
src/app/sale/[id]/page.tsx    售货台：货架 / 购物车 / 记录 三栏
src/app/summary/[id]/page.tsx 总结与报表：明细、结存、导 xlsx
src/app/globals.css           MD3 Expressive token 与全部组件样式
src/components/               弹窗与面板（每个文件一个，名字即用途）
src/lib/                      数据层与算法，界面之外的事都在这
desktop/                      桌面外壳：哈希路由、next 垫片、自绘标题栏
src-tauri/                    Rust：文件 KV、顾客屏 HTTP 服务、导出保存
src-tauri/static/display.html 顾客屏页面（打包时 include_str! 进二进制）
```

`src/lib/` 里几个要认识的：

- `types.ts` — 数据模型（`Activity` / `Product` / `CartLine` / `SaleRecord` / `DiscountRule`）。
- `store.ts` — 三个持久化键与 `useActivities` / `useRecords` / `useCart`。
- `storage.ts` — 乐观写入、失败标记、配额满时的自动瘦身。
- `kv.ts` — 存储后端切换：浏览器 `localStorage` ↔ 桌面 `kv_get/kv_set/kv_remove`。
- `settings.ts` — 全局外观与双屏设置，`sellers:settings`。
- `theme.ts` — 一个强调色 hex 推出整套 MD3 颜色变量（`tokensFor`）。
- `stock.ts` — 已售、结存、占用的算法都在这，界面只负责显示。
- `discount.ts` — 打折 / 抹零 / 一口价的应收口径（`dueOf`、`priceCart`、`discountOf`）。
- `use-scanner.ts` — 扫码枪：全天候监听字符流，出现货架上的条码就加购，不要求回车。
- `export-xlsx.ts` / `export-preset.ts` / `import-preset.ts` / `zip.ts` — 报表与预设搬家。
- `display.ts` — 推给顾客屏的快照结构与端口候选。

## 数据落在哪

| 键 | 内容 |
| --- | --- |
| `sellers:activities` | 所有活动，含货物、价格、条码、进货件数、分类、封面与宣传图 |
| `sellers:records` | 所有成交记录，跨活动放在一起 |
| `sellers:cart:<活动 id>` | 这场没结掉的购物车 |
| `sellers:settings` | 强调色、背景图开关/来源/虚化、双屏开关与端口 |

写入是后台的：改动立刻上屏，没落盘就在右上角 `SaveChip` 亮红，点它可以补写。
浏览器存储有配额，图片写满时会自动去掉部分商品图先保住记录，图片要重新选。

## 功能地图

**活动列表** — 新建/编辑活动，最近进过的置顶；卡片上直接看出营业、休息还是已结束。
进活动时不弹封面：目标页按 MD 的父级到子级开灯放大（从被点卡片的位置淡入放大到整屏，
`src/lib/open-transition.ts`），接着一屏纯色加一个旋转圈停 `OPEN_HOLD_MS`（当前 0.5 秒，数据在本机
读得再快也走完这一段），然后整屏淡入换成内容。加载屏是 `components/LoadingScreen.tsx`，
售货与总结两条路由各带一个 `loading.tsx` 兜网页版首次编译。
换机器靠预设：只有单文件 JSON 一种，商品图、头图、宣传图都以 base64 内嵌在同一个文件里，
导回也读这一个文件。售出记录的 xlsx 报表另有单独入口。

**货架** — 货物、价格、分类都是每场一套，只在货架管理里改。点货物直接加购，长按才出选项；
分类留空就是未分类，删分类不删货。「添加货物」里分两条路：`手动添加` 填表上架，
`从其他活动复制` 先选来源活动，再把那场货物逐条勾选（可全选），只把勾中的复制过来。
货架管理开着时扫码枪照常在听，扫到的条码改为把这行货物滚到眼前并点亮一下，不加入购物车。

**售货台** — 左边货架，中间购物车，右边本场的成交记录，记录区可以收起来给货架让高度。

- 扫码枪全天候待机识别：焦点在哪都一样，字符流里出现货架上的条码就直接加购，不要求回车；
  条码短于 6 位不参与匹配，连扫、码前后带杂字符都能识别，Esc 或回车清缓冲。关掉扫码开关时
  仍然监听，只提示不加购，免得变成查不出来的哑故障。
- 库存：进货件数留空表示这件货不计库存，不提示也不拦；填了就按「结存 − 车上占用」拦超卖。
  结存由现存记录现算，删掉一笔记录那几件自动回到库存。
- 改价：`仅本次` 只影响购物车这一行；`永久改价` 改货架原价并留 `basePrice` 供恢复原价。
- 整单优惠：打折、抹到元/角、一口价三种，只减应收，不动各行单价。
- 结账两段：第一下把按钮换成「确认」并套一圈描边，第二下才记账；件数或应收一变就自动退回
  「结账」，不会拿旧的那一单去确认。现金仍先弹收款框算找零。
- 备注：收银员手填、单次改价理由、永久改价理由、整单优惠理由全部并进 `SaleRecord.note`
  这一个字段，每段带来源前缀（`本单备注：`、`商品A单次价理由：`、`本单合计优惠理由：`），
  同一条不重复写。
- 结账：微信 / 支付宝 / 现金，现金记递来与找零，记录里可补支付平台单号并标核对结果。

**总结与报表** — 按笔明细加进货/已售/结存两张表，导出真 .xlsx（不是 CSV），付款方式与核对
结果按状态着色。

**顾客屏（仅桌面版）** — 设置里开双屏后，本机起一个 HTTP 服务，端口在 8786 / 8080 / 9090 里选，
地址按实际网卡生成，平板打开 `http://<本机地址>:<端口>/display` 就能看见当前购物车。空车时
轮播这场活动的宣传图，图片走 `/promo` 单独一条通道，下载一次自己缓存。推过去的只有顾客该看的
内容，成本、单号、账目一律不出这台机器。

## 界面约定

- 样式统一走 `src/app/globals.css` 里 `:root` 的 MD3 Expressive token；组件只许引用变量，
  不许写死颜色。
- 换主题强调色：活动列表右上角「外观设置」→ 色板或取色器。运行时由 `theme.ts` 的 `tokensFor`
  把这一个色号展开成 20 个 CSS 变量写进 `:root`，全站跟着变；错误红和成功绿不参与换算。
- 触屏热区下限 `--tap`（56px，大屏 64px）；顶栏控件同高、图标同规格由一条 CSS 规则统一管。
- 界面缩放：「外观设置」→ 界面缩放（80%~160%）。实现是给 `<html>` 挂 `zoom`，同时写 `--ui-zoom`。
  `vh`/`vw` 不参与缩放（实测 `zoom:1.4` 时 `100vh` 仍是整个视口），所以凡是「撑满视口」的尺寸
  一律除回去：`calc(100vh / var(--ui-zoom))`，见 `globals.css` 的 `.h-screen`、`Dialog` 的
  `maxHeight`、`desktop/styles.css` 让开标题栏那两条。`position: fixed; inset: 0` 不用管，实测
  缩放后照样盖满整屏。只有固定像素的内容会自动跟着缩放。
- 图标一律 lucide 或内联 SVG，界面上不出现 emoji。
- 全站屏蔽右键（触屏长按会被系统当右键）。
- 任何被拦下的操作都要给一条 toast，不许点了没反应。

## 桌面端几个实测过的坑

- 窗口 `decorations: false`，标题栏是自绘的（`desktop/TitleBar.tsx`）。拖拽和双击最大化靠
  `data-tauri-drag-region`，**子元素也要各自带这个属性**，按钮千万别带。控制条用的
  `core:window:allow-minimize / toggle-maximize / close / start-dragging / is-maximized` 不在
  `core:default` 权限里，得在 `src-tauri/capabilities/default.json` 逐条列出来。
- 打包只配了 `msi`，NSIS 那套下载不动。
- 背景图接口 `https://api.wolfx.jp/img.php` 每次请求 302 到不同图，且 302 那一跳不带
  `Access-Control-Allow-Origin`。Chrome 对每一跳都做 CORS 校验，所以给 `<img>` 加
  `crossOrigin` 必然加载失败——「从背景图自动取强调色」这条路要走得先有同源代理，别直接试。
- 给 dev-dependencies 里的 `tauri` 开 `test` feature，`cargo test` 生成的测试进程会直接崩在加载
  阶段（`STATUS_ENTRYPOINT_NOT_FOUND`，common-controls v6 的 manifest 只发给了 bin）。普通
  `#[cfg(test)]` 单元测试没问题。
- `tauri dev` 会警告 Rust crate 2.10.3 与 `@tauri-apps/api` 2.12.5 不一致。开发时只是警告，窗口控制
  实测正常；但 `tauri build` 会把它当硬错误直接退出，所以打包要带
  `npm run tauri:build -- --ignore-version-mismatches`。想把 crate 升到 2.12 线对齐 npm 走不通：
  那批 crate 要求 rustc 1.90，本机是 1.88.0。

## 还没做的

- 库存盘点对账：现在结存完全由销售记录倒推，丢了货、试吃掉扣不了，需要一个手调流水。
