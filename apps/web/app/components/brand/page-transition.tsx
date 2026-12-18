/**
 * A View Transition per page (`motion.css`): moving to another page
 * cross-fades the old one out and the new one in, on the compositor. Wraps
 * only a layout's `<Outlet />`, so the bars around it stay put. The first load
 * isn't animated (hydration is not a transition), and nothing inside a page
 * animates (`update="none"`): a list's filter or a fresh read just changes.
 */
import type * as React from "react";
import { ViewTransition } from "react";
import { useLocation } from "react-router";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ViewTransition
      key={pathname}
      enter="dr-page-in"
      exit="dr-page-out"
      update="none"
      default="none"
    >
      <div>{children}</div>
    </ViewTransition>
  );
}
