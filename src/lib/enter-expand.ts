"use client";

const GROW_MS = 240;
const FADE_MS = 140;
/** 目标页迟迟没挂上（比如开发环境首次编译这条路由）也得放手，不能让放大层赖在屏上 */
const HOLD_MAX_MS = 2500;

/**
 * 点开活动：把那张卡片放大铺满整屏，然后一直挡着，直到售货页真的挂上才淡出。
 * 淡出早了会先把活动列表闪出来，所以这里等的是卡片从文档上消失，不是固定时长。
 * 克隆层只有一张背景图，不含 backdrop-filter，动的又是 transform/opacity，所以不会掉帧。
 */
export function expandToViewport(card: HTMLElement, image: string): void {
  const rect = card.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!rect.width || !rect.height) return;

  const panel = document.createElement("div");
  panel.className = "enter-expand";
  panel.setAttribute("aria-hidden", "true");
  panel.style.left = `${rect.left}px`;
  panel.style.top = `${rect.top}px`;
  panel.style.width = `${rect.width}px`;
  panel.style.height = `${rect.height}px`;
  panel.style.backgroundImage = `url("${image}")`;
  panel.style.borderRadius = getComputedStyle(card).borderRadius;
  document.body.appendChild(panel);

  // 等比放大到刚好盖住视口（长边为准，短边溢出被视口裁掉），图片才不会被拉变形；
  // 缩放绕元素自身中心，所以位移取「卡片中心 → 视口中心」那段差
  const scale = Math.max(vw / rect.width, vh / rect.height);
  const grown = panel.animate(
    [
      { transform: "none", borderRadius: panel.style.borderRadius },
      {
        transform: `translate(${vw / 2 - (rect.left + rect.width / 2)}px, ${
          vh / 2 - (rect.top + rect.height / 2)
        }px) scale(${scale})`,
        borderRadius: "0px",
      },
    ],
    { duration: GROW_MS, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "forwards" },
  );

  let ready = false;
  void grown.finished.then(
    () => {
      ready = true;
    },
    () => {
      ready = true;
    },
  );

  const startedAt = performance.now();
  const reveal = () => {
    const fade = panel.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_MS,
      fill: "forwards",
    });
    void fade.finished.then(
      () => panel.remove(),
      () => panel.remove(),
    );
  };
  const tick = () => {
    if (!panel.isConnected) return;
    // 卡片还在文档上就说明活动列表还没卸载，下面仍是主界面
    const handedOver = !card.isConnected || performance.now() - startedAt > HOLD_MAX_MS;
    if (!ready || !handedOver) {
      requestAnimationFrame(tick);
      return;
    }
    reveal();
  };
  requestAnimationFrame(tick);
}
