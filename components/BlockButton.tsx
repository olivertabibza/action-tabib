"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * Block / Unblock a person (supabase/moderation.sql). Blocking asks first,
 * then removes follows and connections both ways and hides each person's
 * posts, comments and messages from the other.
 */
export function BlockButton({
  userId,
  name,
  initialBlocked,
  afterBlockHref,
}: {
  userId: string;
  name: string | null;
  initialBlocked: boolean;
  /** Where to go after blocking (e.g. out of a message thread). */
  afterBlockHref?: string;
}) {
  const router = useRouter();
  const [blocked, setBlocked] = useState(initialBlocked);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const who = name || "this person";

  function block() {
    setError(null);
    startTransition(async () => {
      const { error: rpcError } = await createClient().rpc("block_user", { p_user: userId });
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      setBlocked(true);
      setConfirming(false);
      if (afterBlockHref) router.push(afterBlockHref);
      router.refresh();
    });
  }

  function unblock() {
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { error: deleteError } = await supabase
        .from("blocks")
        .delete()
        .eq("blocker_id", user?.id ?? "")
        .eq("blocked_id", userId);
      if (deleteError) {
        setError("Couldn’t unblock. Please try again.");
        return;
      }
      setBlocked(false);
      router.refresh();
    });
  }

  if (blocked) {
    return (
      <Button type="button" variant="outline" onClick={unblock} disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Ban className="size-4" />}
        Unblock
      </Button>
    );
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        onClick={() => setConfirming(true)}
        className="text-text-tertiary"
      >
        <Ban className="size-4" />
        Block
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 rounded-lg border border-border p-3 sm:w-auto">
      <p className="text-sm">
        Block {who}? You won&rsquo;t see each other&rsquo;s posts or comments,
        you&rsquo;ll stop following each other, and neither of you can send
        messages. They aren&rsquo;t told.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="destructive" size="sm" onClick={block} disabled={pending}>
          {pending && <Loader2 className="size-3.5 animate-spin" />}
          Block
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
