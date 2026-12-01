import Link from "next/link";

import { LEGAL, LEGAL_HAS_PLACEHOLDERS } from "@/lib/legal";

/** Shared layout for /privacy, /terms and /support: readable prose column. */
export function LegalPage({
  title,
  updated = true,
  children,
}: {
  title: string;
  updated?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:py-16">
      {LEGAL_HAS_PLACEHOLDERS && (
        <p className="mb-6 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Draft: details in brackets still need filling in (lib/legal.ts).
        </p>
      )}
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      {updated && (
        <p className="mt-2 text-sm text-muted-foreground">
          Effective {LEGAL.effective}
        </p>
      )}
      <div className="mt-8 flex flex-col gap-4 text-[15.5px] leading-relaxed [&_a]:font-medium [&_a]:text-text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
        {children}
      </div>
      <p className="mt-12 text-sm text-muted-foreground">
        <Link href="/privacy">Privacy</Link> ·{" "}
        <Link href="/terms">Terms</Link> ·{" "}
        <Link href="/support">Support</Link>
      </p>
    </main>
  );
}
