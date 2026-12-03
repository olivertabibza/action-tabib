"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * The invite page's buttons. Signed out: on to sign-up with the code, which
 * onboarding redeems. Signed in (e.g. someone on the waitlist): redeem it here.
 * Also records that a person opened the link: this runs in a real browser
 * only, so the robots that fetch links for message previews don't count.
 */
export function InviteActions({
  code,
  signedIn,
  hasProfile,
}: {
  code: string;
  signedIn: boolean;
  hasProfile: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    void createClient().rpc("mark_invite_opened", { p_code: code });
  }, [code]);

  function claim() {
    setError(null);
    startTransition(async () => {
      const { data, error: rpcError } = await createClient().rpc(
        "claim_invite",
        { p_code: code }
      );
      if (rpcError || data) {
        setError(rpcError ? "Something went wrong. Please try again." : data);
        return;
      }
      router.refresh();
      router.push(hasProfile ? "/apply/pending" : "/onboarding");
    });
  }

  if (!signedIn) {
    return (
      <div className="flex flex-col gap-3">
        <Button asChild size="lg" className="h-11 w-full text-base">
          <Link href={`/signup?type=creator&invite=${code}`}>Accept invite</Link>
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already on the waitlist?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Log in
          </Link>
          , then open this link again.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        size="lg"
        onClick={claim}
        disabled={pending}
        className="h-11 w-full text-base"
      >
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? "Using invite…" : "Use this invite"}
      </Button>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
