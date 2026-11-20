// 最小 React 运行时，够 storage.ts 的 hook 用：state 变更会重渲染，effect 只在挂载时跑一次
let hooks = [];
let index = 0;
let effects = [];
let cleanups = [];
let rerender = null;

/** 卸载：把上一轮 effect 的清理跑掉，模拟组件被移除 */
export function resetHooks() {
  const list = cleanups;
  cleanups = [];
  for (const fn of list) fn();
  hooks = [];
  index = 0;
  effects = [];
}

/** 每次渲染前把游标拨回 0，模拟 React 按顺序取 hook */
export function beginRender() {
  index = 0;
}

export function setRerender(fn) {
  rerender = fn;
}

export function useState(initial) {
  const i = index++;
  if (!(i in hooks)) {
    hooks[i] = { value: typeof initial === "function" ? initial() : initial };
  }
  const slot = hooks[i];
  const set = (next) => {
    const value = typeof next === "function" ? next(slot.value) : next;
    if (Object.is(value, slot.value)) return;
    slot.value = value;
    if (rerender) rerender();
  };
  return [slot.value, set];
}

export function useRef(initial) {
  const i = index++;
  if (!(i in hooks)) hooks[i] = { current: initial };
  return hooks[i];
}

export function useCallback(fn) {
  index++;
  return fn;
}

export function useMemo(fn) {
  index++;
  return fn();
}

export function useEffect(fn, deps) {
  const i = index++;
  const prev = hooks[i];
  const changed = !prev || !deps || deps.some((d, k) => !Object.is(d, prev.deps[k]));
  if (changed) {
    hooks[i] = { deps };
    effects.push(fn);
  }
}

export function flushEffects() {
  const list = effects;
  effects = [];
  for (const fn of list) {
    const cleanup = fn();
    if (typeof cleanup === "function") cleanups.push(cleanup);
  }
}
