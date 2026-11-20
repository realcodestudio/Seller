import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import ActivityList from "../src/app/page";
import SalePage from "../src/app/sale/[id]/page";
import SummaryPage from "../src/app/summary/[id]/page";
import { RouterContext, matchPath, useRouterValue } from "./router-context";

function hashPath(): string {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw || raw === "/") return "/";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

export function HashRouter({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(hashPath);

  useEffect(() => {
    const onChange = () => setPath(hashPath());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const push = useCallback((to: string) => {
    const next = to.startsWith("/") ? to : `/${to}`;
    if (hashPath() === next) return;
    window.location.hash = next;
  }, []);

  const back = useCallback(() => window.history.back(), []);

  const value = useMemo(
    () => ({ route: matchPath(path), push, back }),
    [path, push, back],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function RouteView() {
  const { route } = useRouterValue();

  if (route.name === "sale") return <SalePage />;
  if (route.name === "summary") return <SummaryPage />;
  if (route.name === "list") return <ActivityList />;

  return (
    <div className="grid min-h-screen place-items-center">
      <div className="t-title">页面不存在</div>
    </div>
  );
}
