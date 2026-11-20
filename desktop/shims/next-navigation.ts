import { useMemo } from "react";
import { useRouterValue } from "../router-context";

/** 桌面端没有动态路由段，参数由哈希路径解析后从上下文里取 */
export function useParams<
  T extends Record<string, string | string[] | undefined> = Record<
    string,
    string | undefined
  >,
>(): T {
  return useRouterValue().route.params as T;
}

export function useRouter() {
  const { push, back } = useRouterValue();
  return useMemo(
    () => ({
      push,
      back,
      forward: () => window.history.forward(),
      replace: push,
      refresh: () => window.location.reload(),
      prefetch: () => {},
    }),
    [push, back],
  );
}
