"use client";

import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";

import { deleteMyAccount } from "@/app/profile/account-actions";
import { Button } from "@/components/ui/button";

/**
 * Profile → Delete account. Two steps so it can't happen by accident; the
 * second step says exactly what goes.
 */
export function DeleteAccount({ isPro }: { isPro: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await deleteMyAccount();
      // Only returns on failure; success redirects.
      if (result?.error) setError(result.error);
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => setConfirming(true)}
        className="self-start text-destructive hover:text-destructive"
      >
        <Trash2 className="size-4" />
        Delete account
      </Button>
    );
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby="delete-account-title"
      className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
    >
      <p id="delete-account-title" className="font-semibold">
        Delete your account?
      </p>
      <p className="text-sm text-muted-foreground">
        This permanently deletes your profile, photos and files, posts,
        comments, messages, follows and saves
        {isPro ? ", and every project, class, event and article you posted" : ""}
        . It can&rsquo;t be undone.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          onClick={confirm}
          disabled={pending}
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? "Deleting…" : "Delete my account"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setConfirming(false)}
          disabled={pending}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
