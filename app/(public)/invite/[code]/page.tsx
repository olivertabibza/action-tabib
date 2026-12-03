import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { isInviteCode } from "@/lib/invites";
import { titleCase } from "@/lib/marketplace";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InviteActions } from "./invite-actions";

type Preview = {
  inviter_name: string | null;
  inviter_role: string | null;
  inviter_avatar: string | null;
  status: "open" | "used";
};

// One lookup per request, shared by the metadata (the message preview card)
// and the page.
const loadInvite = cache(async (code: string): Promise<Preview | null> => {
  if (!isInviteCode(code)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("invite_preview", { p_code: code });
  return ((data ?? []) as Preview[])[0] ?? null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const invite = await loadInvite(code);
  const title =
    invite?.status === "open"
      ? `${invite.inviter_name || "A member"} invited you to Action`
      : "Action invite";
  const description =
    "A private invite to Action, the network for actors, writers and filmmakers.";
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: "Action" },
    robots: { index: false },
  };
}

/**
 * /invite/<code>: the page a texted invite link opens. Shows who sent it, then
 * hands the code to sign-up (or, for someone already signed in, claims it).
 * Pros need an invite; admins still review everyone (supabase/invites.sql).
 */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const invite = await loadInvite(code);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;
  let hasProfile = false;
  if (user && signedIn) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    hasProfile = !!profile;
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 sm:py-20">
      <Card className="w-full max-w-md p-2">
        {!invite ? (
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              <h1>This invite link isn&rsquo;t valid</h1>
            </CardTitle>
            <CardDescription>
              Check that you opened the whole link, or ask the person who sent
              it for a new one.
            </CardDescription>
          </CardHeader>
        ) : invite.status === "used" ? (
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              <h1>This invite has been used</h1>
            </CardTitle>
            <CardDescription>
              Each invite works once. Ask{" "}
              {invite.inviter_name || "the person who sent it"} for another
              one.
            </CardDescription>
          </CardHeader>
        ) : (
          <>
            <CardHeader className="items-center text-center">
              <Avatar
                name={invite.inviter_name}
                photoPath={invite.inviter_avatar}
                className="mx-auto mb-2 size-16 text-xl"
              />
              <CardTitle className="text-2xl">
                <h1>
                  {invite.inviter_name || "A member"} invited you to Action
                </h1>
              </CardTitle>
              <CardDescription>
                {invite.inviter_role
                  ? `${titleCase(invite.inviter_role)} · `
                  : ""}
                Action is the private network where actors, writers and
                filmmakers find projects, classes and each other.
                Professionals join by invite.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <InviteActions
                code={code}
                signedIn={signedIn}
                hasProfile={hasProfile}
              />
              <p className="text-center text-sm text-muted-foreground">
                We review every professional profile before it goes live.
              </p>
            </CardContent>
          </>
        )}
        {!invite || invite.status === "used" ? (
          <CardContent className="flex justify-center">
            <Button asChild variant="outline" className="h-11 px-5 text-base">
              <Link href="/">About Action</Link>
            </Button>
          </CardContent>
        ) : null}
      </Card>
    </main>
  );
}
