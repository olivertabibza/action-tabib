"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, MessageSquare, Plus, Share, Trash2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { inviteMessage } from "@/lib/invites";
import { Button } from "@/components/ui/button";

export type MyInvite = {
  id: string;
  code: string;
  created_at: string;
  opened_at: string | null;
  claimed_at: string | null;
  invitee_name: string | null;
  invitee_status: "applied" | "approved" | null;
};

const inviteUrl = (code: string) => `${window.location.origin}/invite/${code}`;

function statusLabel(i: MyInvite) {
  if (i.invitee_status === "approved") return `${i.invitee_name || "They"} joined Action`;
  if (i.invitee_status === "applied") return `${i.invitee_name || "Someone"} applied`;
  return i.opened_at ? "Opened, not used yet" : "Not used yet";
}

/**
 * Profile → Invites: an approved pro's private invite links (supabase/
 * invites.sql). Each link works once. Text it from your own phone (it opens
 * Messages with the invite filled in), share it anywhere, or copy it. An
 * unused link can be deleted to get the invite back.
 */
export function InvitesCard({
  userId,
  initial,
  initialLeft,
}: {
  userId: string;
  initial: MyInvite[];
  /** null = unlimited (admins) */
  initialLeft: number | null;
}) {
  const [invites, setInvites] = useState(initial);
  const [left, setLeft] = useState(initialLeft);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, startCreate] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function create() {
    setError(null);
    startCreate(async () => {
      const { data, error: insertError } = await createClient()
        .from("invites")
        .insert({ inviter_id: userId })
        .select("id, code, created_at")
        .single();
      if (insertError || !data) {
        setError(insertError?.message ?? "Couldn’t create a link. Please try again.");
        return;
      }
      setInvites((prev) => [
        { ...data, opened_at: null, claimed_at: null, invitee_name: null, invitee_status: null },
        ...prev,
      ]);
      setLeft((n) => (n === null ? null : n - 1));
    });
  }

  async function remove(id: string) {
    setError(null);
    setDeletingId(id);
    const { error: deleteError } = await createClient().from("invites").delete().eq("id", id);
    setDeletingId(null);
    if (deleteError) {
      setError("Couldn’t delete that link. Please try again.");
      return;
    }
    setInvites((prev) => prev.filter((i) => i.id !== id));
    setLeft((n) => (n === null ? null : n + 1));
  }

  function text(code: string) {
    // "sms:?&body=" opens Messages with the text filled in on iPhone and Android.
    window.location.assign(
      `sms:?&body=${encodeURIComponent(inviteMessage(inviteUrl(code)))}`
    );
  }

  async function share(code: string, id: string) {
    const url = inviteUrl(code);
    if (navigator.share) {
      try {
        await navigator.share({ text: inviteMessage(url) });
      } catch {
        // Closed the share sheet: nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
    } catch {
      setError(`Copy this link: ${url}`);
    }
  }

  const canCreate = left === null || left > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {left === null
            ? "Admins have unlimited invites."
            : left === 1
              ? "1 invite left."
              : `${left} invites left.`}{" "}
          Each link works once, and we still review everyone who joins.
        </p>
        <Button type="button" onClick={create} disabled={!canCreate || creating}>
          {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          New invite link
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {invites.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {invites.map((i) => {
            const used = !!i.claimed_at;
            return (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{statusLabel(i)}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    /invite/{i.code}
                  </p>
                </div>
                {!used && (
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="outline" size="sm" onClick={() => text(i.code)}>
                      <MessageSquare className="size-3.5" />
                      Text
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => share(i.code, i.id)}
                    >
                      {copiedId === i.id ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Share className="size-3.5" />
                      )}
                      {copiedId === i.id ? "Copied" : "Share"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete this link"
                      onClick={() => remove(i.id)}
                      disabled={deletingId === i.id}
                    >
                      {deletingId === i.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
