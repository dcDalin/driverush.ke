import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowLeftIcon,
  CropIcon,
  MenuIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/ui/sheet";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";

import { TOOLS } from "~/lib/tools";

import type { Route } from "./+types/tools-layout";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Tools · DriveRush" },
    { name: "robots", content: "noindex,nofollow" },
    {
      name: "description",
      content: "Internal authoring tools for DriveRush content.",
    },
  ];
}

/** The tool list, rendered both in the desktop sidebar and the mobile sheet. */
function ToolNav({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-col gap-1">
      <Link
        to="/tools"
        onClick={onNavigate}
        data-active={pathname === "/tools" || undefined}
        className={cn(
          "flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2",
          "font-sans text-[11px] font-medium tracking-wider text-ink-3 uppercase",
          "transition-colors duration-100 ease-snap outline-none",
          "hover:text-ink focus-visible:border-line focus-visible:bg-paper-3 focus-visible:text-ink",
          "data-[active]:bg-ink data-[active]:text-paper data-[active]:hover:text-paper",
        )}
      >
        All tools
      </Link>

      <div className="my-2 border-t border-line" />

      {TOOLS.map((tool) => {
        const active = pathname === tool.path;
        const soon = tool.status === "soon";
        const className = cn(
          "group/tool flex items-start gap-2.5 rounded-lg border border-transparent px-3 py-2.5",
          "transition-colors duration-100 ease-snap outline-none",
          soon
            ? "cursor-not-allowed text-ink-4"
            : "text-ink-2 hover:text-ink focus-visible:border-line focus-visible:bg-paper-3 focus-visible:text-ink",
          active && "bg-ink text-paper hover:text-paper",
        );
        const inner = (
          <>
            <Icon icon={tool.icon} size={18} className="mt-px shrink-0" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 font-display text-[12.5px] font-bold tracking-wide uppercase">
                {tool.title}
                {soon && (
                  <span className="rounded-lg border border-current px-1 py-px font-sans text-[8.5px] font-semibold tracking-wider uppercase">
                    Soon
                  </span>
                )}
              </span>
            </span>
          </>
        );
        return soon ? (
          <span key={tool.slug} className={className} aria-disabled>
            {inner}
          </span>
        ) : (
          <Link
            key={tool.slug}
            to={tool.path}
            onClick={onNavigate}
            data-active={active || undefined}
            className={className}
          >
            {inner}
          </Link>
        );
      })}

      <div className="my-2 border-t border-line" />

      <Link
        to="/"
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-2 px-3 py-2",
          "font-sans text-[10.5px] font-medium tracking-wider text-ink-3 uppercase",
          "transition-colors duration-100 outline-none hover:text-ink focus-visible:text-ink",
        )}
      >
        <Icon icon={ArrowLeftIcon} size={13} />
        Back to site
      </Link>
    </nav>
  );
}

function SidebarHeader() {
  return (
    <Link
      to="/tools"
      className="flex items-center gap-2.5 border-b border-line bg-ink px-4 py-3.5 text-paper outline-none"
    >
      <span className="flex size-7 items-center justify-center rounded-md border border-paper bg-paper text-ink">
        <Icon icon={CropIcon} size={15} />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[13px] font-bold tracking-tight">
          DriveRush
        </span>
        <span className="mt-0.5 block font-sans text-[9px] font-medium tracking-[0.2em] text-ink-200 uppercase">
          Tools · internal
        </span>
      </span>
    </Link>
  );
}

export default function ToolsLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-paper-2 text-ink md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <SidebarHeader />
        <div className="flex-1 overflow-y-auto p-3">
          <ToolNav />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <Link to="/tools" className="flex items-center gap-2 outline-none">
          <span className="flex size-7 items-center justify-center rounded-md border border-line bg-ink text-paper">
            <Icon icon={CropIcon} size={14} />
          </span>
          <span className="font-display text-[13px] font-bold tracking-tight">
            DriveRush <span className="text-ink-3">Tools</span>
          </span>
        </Link>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="paper" size="sm" aria-label="Open tools menu">
              <Icon icon={MenuIcon} size={16} />
              Tools
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader>
              <SheetTitle>DriveRush Tools</SheetTitle>
            </SheetHeader>
            <SheetBody className="p-3">
              <ToolNav onNavigate={() => setOpen(false)} />
            </SheetBody>
          </SheetContent>
        </Sheet>
      </header>

      {/* Content */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-5xl px-5 py-7 sm:px-8 sm:py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
