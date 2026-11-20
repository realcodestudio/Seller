import {
  createElement,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useRouterValue } from "../router-context";

export interface LinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  children?: ReactNode;
}

/** 桌面端没有服务端跳转，链接一律走哈希路由 */
export default function Link({ href, children, onClick, ...rest }: LinkProps) {
  const { push } = useRouterValue();

  return createElement(
    "a",
    {
      ...rest,
      href: `#${href}`,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
          return;
        }
        event.preventDefault();
        push(href);
      },
    },
    children,
  );
}
