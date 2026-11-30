"use client";

import { useLinkStatus } from "next/link";

import { cn } from "@/lib/utils";

/**
 * The accent bar on top of a mobile bottom tab. Render it inside the tab's
 * <Link>: it shows on the active tab, and also lights up on the tab you just
 * tapped while that page is still on its way, so the tap registers instantly
 * even on a slow connection. Always rendered (opacity toggles) so the tab
 * never shifts.
 */
export function TabIndicator({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "absolute top-0 h-[3px] w-[34px] rounded-b-[3px] bg-accent transition-opacity",
        active || pending ? "opacity-100" : "opacity-0",
        pending && "animate-pulse"
      )}
    />
  );
}
