import type { Metadata } from "next";
import Link from "next/link";
import { Flag } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { viewerTimeZone } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { AdminNav } from "../admin-nav";
import { ReportActions } from "./report-actions";

export const metadata: Metadata = { title: "Reports · Admin" };

const STATUSES = ["open", "resolved", "dismissed"] as const;
type Status = (typeof STATUSES)[number];

const REASON: Record<string, string> = {
  harassment: "Harassment, bullying or hate",
  inappropriate: "Sexual, violent or inappropriate",
  spam: "Spam or a scam",
  fake: "Fake or impersonation",
  other: "Something else",
};

// Where an admin can see the reported thing for themselves, when it has a page.
function targetHref(type: string, id: string, ownerId: string | null) {
  switch (type) {
    case "profile":
      return `/profile/${id}`;
    case "project":
      return `/projects/${id}`;
    case "class":
      return `/classes/${id}`;
    case "event":
      return `/explore/events/${id}`;
    case "article":
      return `/explore/articles/${id}`;
    default:
      // Posts, comments, messages and reviews have no page of their own.
      return ownerId ? `/profile/${ownerId}` : null;
  }
}

type Row = {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  excerpt: string | null;
  status: Status;
  created_at: string;
  reporter: { display_name: string | null } | null;
  owner: { id: string; display_name: string | null } | null;
};

/**
 * Admin → Reports (supabase/moderation.sql). Apple expects reports to be
 * acted on quickly: remove the content, delete the account behind it, or
 * dismiss the report. Oldest open reports first.
 */
export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status: raw } = await searchParams;
  const status: Status = STATUSES.includes(raw as Status) ? (raw as Status) : "open";
  const supabase = await createClient();
  const tz = await viewerTimeZone();

  const { data, error } = await supabase
    .from("reports")
    .select(
      "id, target_type, target_id, reason, details, excerpt, status, created_at, reporter:profiles!reports_reporter_id_fkey(display_name), owner:profiles!reports_target_owner_id_fkey(id, display_name)"
    )
    .eq("status", status)
    .order("created_at", { ascending: status === "open" })
    .limit(100);
  const reports = (data ?? []) as unknown as Row[];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Admin</h1>
      <p className="mt-2 text-muted-foreground">
        Reports from members. Act on open ones within a day.
      </p>

      <div className="mt-8">
        <AdminNav active="reports" />
      </div>

      <div className="mb-6 flex gap-1" role="tablist">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "open" ? "/admin/reports" : `/admin/reports?status=${s}`}
            role="tab"
            aria-selected={s === status}
            className={cn(
              "focus-ring rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition-colors",
              s === status ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s}
          </Link>
        ))}
      </div>

      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Couldn&rsquo;t load reports: {error.message}
        </p>
      )}

      {!error && reports.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-14 text-center text-muted-foreground">
          <Flag className="size-6" aria-hidden />
          <p>No {status} reports.</p>
        </div>
      )}

      <ul className="flex flex-col gap-3">
        {reports.map((r) => {
          const href = targetHref(r.target_type, r.target_id, r.owner?.id ?? null);
          return (
            <li key={r.id} className="rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold uppercase tracking-wide">
                  {r.target_type}
                </span>
                <span className="font-semibold">{REASON[r.reason] ?? r.reason}</span>
                <span className="text-sm text-muted-foreground">
                  ·{" "}
                  {new Date(r.created_at).toLocaleString("en-US", {
                    timeZone: tz,
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>

              {r.excerpt && (
                <blockquote className="mt-3 whitespace-pre-wrap border-l-2 border-border pl-3 text-[15px] text-text-secondary">
                  {r.excerpt}
                </blockquote>
              )}
              {r.details && (
                <p className="mt-2 text-sm">
                  <span className="text-muted-foreground">Reporter says: </span>
                  {r.details}
                </p>
              )}

              <p className="mt-2 text-sm text-muted-foreground">
                By {r.owner?.display_name || "a deleted account"} · reported by{" "}
                {r.reporter?.display_name || "a member"}
                {href && (
                  <>
                    {" · "}
                    <Link href={href} className="font-medium text-foreground underline underline-offset-4">
                      View
                    </Link>
                  </>
                )}
              </p>

              <ReportActions
                reportId={r.id}
                targetType={r.target_type}
                targetId={r.target_id}
                ownerId={r.owner?.id ?? null}
                ownerName={r.owner?.display_name ?? null}
                status={r.status}
              />
            </li>
          );
        })}
      </ul>
    </main>
  );
}
