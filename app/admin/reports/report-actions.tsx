"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * The actions on one report. Removing content or deleting an account asks
 * first; both can't be undone. All of them close the report
 * (supabase/moderation.sql).
 */
export function ReportActions({
  reportId,
  targetType,
  targetId,
  ownerId,
  ownerName,
  status,
}: {
  reportId: string;
  targetType: string;
  targetId: string;
  ownerId: string | null;
  ownerName: string | null;
  status: "open" | "resolved" | "dismissed";
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"remove" | "delete-user" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(fn: string, args: Record<string, string>) {
    setError(null);
    startTransition(async () => {
      const { error: rpcError } = await createClient().rpc(fn, args);
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      setConfirm(null);
      router.refresh();
    });
  }

  if (status !== "open") {
    return (
      <div className="mt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => run("admin_set_report_status", { p_report: reportId, p_status: "open" })}
        >
          Reopen
        </Button>
      </div>
    );
  }

  const canRemove = targetType !== "profile";
  const who = ownerName || "this account";

  return (
    <div className="mt-3 flex flex-col gap-2">
      {confirm ? (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <p className="text-sm">
            {confirm === "remove"
              ? `Permanently delete this ${targetType}? It can't be undone.`
              : `Delete ${who}'s account and everything they posted? It can't be undone.`}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() =>
                confirm === "remove"
                  ? run("admin_remove_content", { p_type: targetType, p_id: targetId })
                  : run("admin_delete_user", { p_user: ownerId! })
              }
            >
              {pending && <Loader2 className="size-3.5 animate-spin" />}
              {confirm === "remove" ? "Delete it" : "Delete account"}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canRemove && (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirm("remove")}>
              Remove {targetType}
            </Button>
          )}
          {ownerId && (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirm("delete-user")}>
              Delete account
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => run("admin_set_report_status", { p_report: reportId, p_status: "resolved" })}
          >
            Mark handled
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => run("admin_set_report_status", { p_report: reportId, p_status: "dismissed" })}
          >
            Dismiss
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
