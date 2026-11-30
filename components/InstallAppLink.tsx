"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Smartphone } from "lucide-react";

import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function inBrowser() {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return !(
    window.matchMedia("(display-mode: standalone)").matches || nav.standalone
  );
}

/**
 * "Get the app" link to /install. Hidden when Action is already running as
 * the installed Home Screen app, and on the server render (so there's no
 * flash of it inside the app).
 */
export function InstallAppLink({ className }: { className?: string }) {
  const show = useSyncExternalStore(subscribe, inBrowser, () => false);
  if (!show) return null;
  return (
    <Link
      href="/install"
      className={cn(
        "focus-ring inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted",
        className
      )}
    >
      <Smartphone className="size-4" aria-hidden />
      Get the app on your phone
    </Link>
  );
}
