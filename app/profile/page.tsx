import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { signedPortfolioUrls } from "@/lib/portfolio";
import { LogoutButton } from "@/components/LogoutButton";
import { AvatarUploader } from "@/components/AvatarUploader";
import { AppearanceSetting } from "@/components/ThemeToggle";
import { InstallAppLink } from "@/components/InstallAppLink";
import { DeleteAccount } from "@/components/DeleteAccount";
import { BlockedPeople } from "@/components/BlockedPeople";
import { InvitesCard, type MyInvite } from "./invites-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProfileForm } from "./profile-form";
import { WorkSamplesManager, type WorkSample } from "./work-samples-manager";
import { ProfileTabs } from "./profile-tabs";
import { PortfolioManager } from "./portfolio-manager";

export const metadata: Metadata = { title: "Your profile" };

function accountLabel(accountType: string | null | undefined) {
  if (accountType === "professional") return "Industry Professional";
  if (accountType === "consumer") return "Fan";
  return "Member";
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Belt-and-braces: the proxy already guards this route, but we never want to
  // render a profile without a session.
  if (!user) {
    redirect("/login");
  }

  // Explicit columns: profiles.email isn't readable (supabase/profile-privacy.sql).
  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "account_type, application_status, portfolio_files, display_name, role, headline, bio, skills, is_admin, avatar_path"
    )
    .eq("id", user.id)
    .maybeSingle();

  // UX B-13: a fan's own profile lives at /fan/profile (name only). This page's
  // form asks for a film role and headline, which fans don't have. Only the
  // owner's page redirects; /profile/[id] stays public.
  if (profile?.account_type === "consumer") {
    redirect("/fan/profile");
  }

  // The "portfolios" bucket is PRIVATE, so a plain public URL won't load. We
  // mint a short-lived signed URL on the server for each uploaded file.
  const files = await signedPortfolioUrls(supabase, profile?.portfolio_files);

  const isProfessional = profile?.account_type === "professional";
  const isApprovedPro =
    isProfessional && profile?.application_status === "approved";

  // Invite links (supabase/invites.sql): approved pros and admins, not demo
  // guests.
  const canInvite = (isApprovedPro || !!profile?.is_admin) && !user.is_anonymous;
  let invites: MyInvite[] = [];
  let invitesLeft: number | null = 0;
  if (canInvite) {
    const [{ data: list }, { data: left }] = await Promise.all([
      supabase.rpc("my_invites"),
      supabase.rpc("invites_left"),
    ]);
    invites = (list ?? []) as MyInvite[];
    invitesLeft = left as number | null;
  }

  // Work samples (public bucket — plain URLs, minted client-side in the
  // manager). Only professionals have these.
  let workSamples: WorkSample[] = [];
  if (isProfessional) {
    const { data } = await supabase
      .from("work_samples")
      .select("id, title, storage_path")
      .eq("profile_id", user.id)
      .order("created_at", { ascending: false });
    workSamples = data ?? [];
  }

  // The stats that used to sit in the Feed's left rail (UX B-07: the Feed is
  // for updates now). Approved pros only; these are their network numbers.
  let stats: { label: string; value: number; href?: string }[] = [];
  if (isApprovedPro) {
    const [connections, vouches, enrolled, saved] = await Promise.all([
      supabase.rpc("connection_count", { p_profile_id: user.id }),
      supabase
        .from("endorsements")
        .select("*", { count: "exact", head: true })
        .eq("subject_id", user.id),
      supabase
        .from("class_enrollments")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("saved_items")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id),
    ]);
    stats = [
      {
        label: "Connections",
        value: Number(connections.data ?? 0),
        href: "/profile/network",
      },
      { label: "Vouches", value: vouches.count ?? 0 },
      { label: "Classes enrolled", value: enrolled.count ?? 0, href: "/classes" },
      { label: "Saved", value: saved.count ?? 0, href: "/profile/saved" },
    ];
  }

  const initial = {
    display_name: profile?.display_name ?? "",
    role: profile?.role ?? "",
    headline: profile?.headline ?? "",
    bio: profile?.bio ?? "",
    skills: Array.isArray(profile?.skills) ? profile.skills : [],
  };

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
      {isApprovedPro && <ProfileTabs active="profile" />}
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Your profile
        </h1>
        <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand">
          {accountLabel(profile?.account_type)}
        </span>
      </div>

      {stats.length > 0 && (
        <ul className="-mt-2 mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => {
            const body = (
              <>
                <span className="block text-xs text-muted-foreground">
                  {s.label}
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold">
                  {s.value}
                </span>
              </>
            );
            const box = "block rounded-xl border border-border bg-card px-4 py-3";
            return (
              <li key={s.label}>
                {s.href ? (
                  <Link
                    href={s.href}
                    className={`${box} transition-colors hover:border-brand`}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-col gap-6">
        {/* Editable details */}
        <Card className="p-2">
          <CardHeader>
            <CardTitle className="text-xl">Details</CardTitle>
            <CardDescription>
              How you show up on Action: your photo, name and role.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {/* UX B-01: there was no way to add a photo anywhere. */}
            <AvatarUploader
              userId={user.id}
              name={profile?.display_name ?? null}
              photoPath={profile?.avatar_path ?? null}
            />
            <ProfileForm initial={initial} showSkills={isProfessional} />
          </CardContent>
        </Card>

        {/* Work samples — short clips shown publicly on the pro's profile. */}
        {isProfessional && (
          <Card className="p-2">
            <CardHeader>
              <CardTitle className="text-xl">Your work</CardTitle>
              <CardDescription>
                Short clips — shorts, reels, scenes — shown on your public
                profile. Up to 6.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WorkSamplesManager userId={user.id} initial={workSamples} />
            </CardContent>
          </Card>
        )}

        {canInvite && (
          <Card className="p-2">
            <CardHeader>
              <CardTitle className="text-xl">Invites</CardTitle>
              <CardDescription>
                Professionals join Action by invite. Send yours to people
                you&rsquo;d vouch for.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InvitesCard
                userId={user.id}
                initial={invites}
                initialLeft={invitesLeft}
              />
            </CardContent>
          </Card>
        )}

        {/* Account info (read-only). Demo guests have no email and are
            always light (see app/(public)/demo/route.ts), so they get none. */}
        {!user.is_anonymous && (
          <Card className="p-2">
            <CardHeader>
              <CardTitle className="text-xl">Account</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {/* Demo guests (anonymous sign-ins) have no email. */}
              {user.email && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Email</p>
                  <p className="mt-1">{user.email}</p>
                </div>
              )}
              {/* Appearance lives here, not in the top bar (UX B-19). */}
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Appearance
                </p>
                <div className="mt-2">
                  <AppearanceSetting />
                </div>
              </div>
              <InstallAppLink className="self-start" />
              <p className="text-sm text-muted-foreground">
                <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
                {" · "}
                <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
                {" · "}
                <Link href="/support" className="hover:text-foreground hover:underline">Support</Link>
              </p>
              <BlockedPeople />
              <DeleteAccount isPro={profile?.account_type === "professional"} />
            </CardContent>
          </Card>
        )}

        {/* Portfolio (private files, shown via signed URLs) */}
        {isProfessional && (
          <Card className="p-2">
            <CardHeader>
              <CardTitle className="text-xl">Portfolio</CardTitle>
              <CardDescription>
                Your resume, reel, style book or other work, up to 10 files.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PortfolioManager userId={user.id} files={files} />
            </CardContent>
          </Card>
        )}
      </div>

      {/* Phone only, approved pros only: ProShell's header hides Log out below
          `sm` and the bottom tab bar has no room for it (same pattern as the
          fan Profile page). Everyone else here gets SiteNav, which has its own. */}
      {/* Phone only: the header's Admin link is hidden below `sm` (UX B-14). */}
      {profile?.is_admin && (
        <Link
          href="/admin"
          className="mt-8 inline-flex w-full items-center justify-center rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:hidden"
        >
          Admin tools
        </Link>
      )}
      {isApprovedPro && (
        <LogoutButton className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 sm:hidden" />
      )}
    </main>
  );
}
