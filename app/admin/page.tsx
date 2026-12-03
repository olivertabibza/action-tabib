import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, FileText, Inbox } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { titleCase } from "@/lib/marketplace";
import { signedPortfolioUrls, type PortfolioFile } from "@/lib/portfolio";
import { reviewReasons } from "@/lib/review-reasons";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { AdminNav } from "./admin-nav";
import { DecisionButtons } from "./decision-buttons";
import { AdminSearch, sanitizeQuery, waitingLabel } from "./review-queue";

export const metadata: Metadata = { title: "Applications · Admin" };

// "waitlisted": professionals who applied without an invite (supabase/invites.sql).
const STATUSES = ["pending", "waitlisted", "approved", "rejected"] as const;
type Status = (typeof STATUSES)[number];

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status: statusParam, q: qParam } = await searchParams;
  const q = sanitizeQuery(qParam);
  const status: Status = STATUSES.includes(statusParam as Status)
    ? (statusParam as Status)
    : "pending";

  const supabase = await createClient();

  // PX F24: the pending queue is oldest first, so whoever has waited longest
  // is at the top. Decided lists stay alphabetical.
  let query = supabase
    .from("profiles")
    .select("id, display_name, role, headline, bio, portfolio_files, created_at")
    .eq("account_type", "professional")
    .eq("application_status", status);
  if (q) {
    query = query.or(
      `display_name.ilike.%${q}%,role.ilike.%${q}%,headline.ilike.%${q}%`
    );
  }
  const { data: applicants, error } = await (status === "pending" ||
  status === "waitlisted"
    ? query.order("created_at", { ascending: true })
    : query.order("display_name"));
  const now = new Date().getTime();
  const reasons = await reviewReasons(
    supabase,
    "profile",
    (applicants ?? []).map((a) => a.id)
  );

  // profiles.email isn't readable; admins get login emails from
  // admin_profile_emails (supabase/profile-privacy.sql).
  const { data: emailRows } = await supabase.rpc("admin_profile_emails", {
    p_ids: (applicants ?? []).map((a) => a.id),
  });
  const emailById = new Map<string, string>(
    ((emailRows ?? []) as { id: string; email: string }[]).map((r) => [
      r.id,
      r.email,
    ])
  );

  // Who invited each applicant (supabase/invites.sql). Admins read every invite
  // and every profile.
  const { data: inviteRows } = await supabase
    .from("invites")
    .select("claimed_by, inviter:profiles!invites_inviter_id_fkey(display_name)")
    .in("claimed_by", (applicants ?? []).map((a) => a.id));
  const invitedBy = new Map<string, string>(
    (
      (inviteRows ?? []) as unknown as {
        claimed_by: string;
        inviter: { display_name: string | null } | null;
      }[]
    ).map((r) => [r.claimed_by, r.inviter?.display_name || "a member"])
  );

  // Portfolio files live in a PRIVATE bucket; mint short-lived signed URLs.
  const filesByProfile = new Map<string, PortfolioFile[]>();
  for (const a of applicants ?? []) {
    filesByProfile.set(a.id, await signedPortfolioUrls(supabase, a.portfolio_files));
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Admin</h1>
      <p className="mt-2 text-muted-foreground">
        Review industry professional applications.
      </p>

      <div className="mt-8">
        <AdminNav active="applications" />
      </div>

      {/* Status filter */}
      <div className="mb-6 flex gap-1">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "pending" ? "/admin" : `/admin?status=${s}`}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium capitalize transition-colors pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center pointer-coarse:px-4",
              s === status
                ? "bg-brand text-brand-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {s}
          </Link>
        ))}
      </div>

      <AdminSearch
        action="/admin"
        status={status}
        q={q}
        placeholder="Search name, role or headline"
      />

      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Couldn&rsquo;t load applications: {error.message}
        </p>
      )}

      {!error && applicants && applicants.length > 0 ? (
        <div className="flex flex-col gap-4">
          {applicants.map((a) => {
            const files = filesByProfile.get(a.id) ?? [];
            const email = emailById.get(a.id);
            return (
              <Card key={a.id} className="p-2">
                <CardContent className="flex flex-col gap-4 pt-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl font-semibold">
                      <Link
                        href={`/profile/${a.id}`}
                        className="hover:underline"
                      >
                        {a.display_name || "Unnamed applicant"}
                      </Link>
                    </h2>
                    {a.role && (
                      <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">
                        {titleCase(a.role)}
                      </span>
                    )}
                    {(status === "pending" || status === "waitlisted") &&
                      a.created_at && (
                        <span className="text-sm text-muted-foreground">
                          {waitingLabel(a.created_at, now)}
                        </span>
                      )}
                  </div>

                  {invitedBy.has(a.id) && (
                    <p className="text-sm text-muted-foreground">
                      Invited by {invitedBy.get(a.id)}
                    </p>
                  )}

                  {email && (
                    <a
                      href={`mailto:${email}`}
                      className="text-sm text-brand hover:underline"
                    >
                      {email}
                    </a>
                  )}

                  {a.headline && (
                    <p className="text-foreground/90">{a.headline}</p>
                  )}
                  {a.bio && (
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {a.bio}
                    </p>
                  )}

                  <div>
                    <p className="mb-2 text-sm font-medium text-muted-foreground">
                      Portfolio
                    </p>
                    {files.length > 0 ? (
                      <ul className="flex flex-col gap-2">
                        {files.map((file) => (
                          <li key={file.url}>
                            <a
                              href={file.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm transition-colors hover:border-brand hover:bg-muted/50"
                            >
                              <FileText className="size-4 shrink-0 text-brand" />
                              <span className="truncate">{file.name}</span>
                              <ExternalLink className="ml-auto size-4 shrink-0 text-muted-foreground" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No portfolio files uploaded.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-border pt-4">
                    <DecisionButtons
                      profileId={a.id}
                      current={status}
                      initialReason={reasons.get(a.id)}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        !error && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-16 text-center">
            <Inbox className="size-8 text-muted-foreground" />
            <p className="font-medium">
              {q ? `No ${status} applications match “${q}”` : `No ${status} applications`}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {q
                ? "Try a different name, role or headline."
                : status === "pending"
                ? "Nothing waiting for review right now."
                : `No one is ${status} yet.`}
            </p>
          </div>
        )
      )}
    </main>
  );
}
