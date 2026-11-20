import { createContext, useContext } from "react";

export type RouteName = "list" | "sale" | "summary" | "notfound";

export interface RouteMatch {
  name: RouteName;
  params: Record<string, string>;
}

export interface RouterValue {
  route: RouteMatch;
  push: (to: string) => void;
  back: () => void;
}

export const RouterContext = createContext<RouterValue | null>(null);

export function useRouterValue(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error("缺少路由上下文");
  return value;
}

/** 桌面端没有服务端路由，路径按 /、/sale/:id、/summary/:id 三段匹配 */
export function matchPath(path: string): RouteMatch {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "list", params: {} };
  if (parts[0] === "sale" && parts[1]) {
    return { name: "sale", params: { id: decodeURIComponent(parts[1]) } };
  }
  if (parts[0] === "summary" && parts[1]) {
    return { name: "summary", params: { id: decodeURIComponent(parts[1]) } };
  }
  return { name: "notfound", params: {} };
}
