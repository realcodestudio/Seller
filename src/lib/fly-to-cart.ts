const FLY_MS = 520;

/**
 * 把货架上的货架图「抛」进购物车：只动 transform/opacity，落地用一圈涟漪收尾。
 * 找不到源图（扫码加购、商品被筛掉）就什么都不做。
 */
export function flyToCart(source: HTMLElement | null, target: HTMLElement | null) {
  if (!source || !target) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const img = source.querySelector("img");
  if (!img) return;

  const from = img.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const landX = to.left + to.width / 2;
  const landY = to.top + 76;

  const ghost = img.cloneNode(true) as HTMLImageElement;
  ghost.removeAttribute("class");
  ghost.removeAttribute("alt");
  ghost.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;` +
    "object-fit:cover;border-radius:var(--shape-s);z-index:90;pointer-events:none;" +
    "box-shadow:0 12px 28px rgba(0,0,0,0.24)";
  document.body.appendChild(ghost);

  const dx = landX - (from.left + from.width / 2);
  const dy = landY - (from.top + from.height / 2);

  const flight = ghost.animate(
    [
      { transform: "translate(0px, 0px) scale(1) rotate(0deg)", offset: 0, easing: "cubic-bezier(0.6, 0.04, 0.4, 0.6)" },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.34 - 96}px) scale(0.72) rotate(-9deg)`, offset: 0.5, easing: "cubic-bezier(0.3, 0.6, 0.36, 1)" },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2) rotate(-14deg)`, offset: 1 },
    ],
    { duration: FLY_MS },
  );

  const drop = () => ghost.remove();
  flight.onfinish = () => {
    drop();
    // 涟漪是 fixed 的一层皮，不参与布局，不会像缩放整张卡那样把画面顶宽
    const ring = document.createElement("div");
    ring.style.cssText =
      `position:fixed;left:${landX - 30}px;top:${landY - 30}px;width:60px;height:60px;` +
      "border-radius:50%;border:3px solid var(--md-primary);z-index:90;pointer-events:none";
    document.body.appendChild(ring);
    const splash = ring.animate(
      [
        { transform: "scale(0.3)", opacity: 0.85 },
        { transform: "scale(1.6)", opacity: 0 },
      ],
      { duration: 420, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
    splash.onfinish = () => ring.remove();
    splash.oncancel = () => ring.remove();
  };
  flight.oncancel = drop;
}
