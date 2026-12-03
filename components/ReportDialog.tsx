"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Flag, Loader2, X } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ReportTarget =
  | "profile"
  | "post"
  | "comment"
  | "message"
  | "project"
  | "class"
  | "event"
  | "article"
  | "review";

const NOUN: Record<ReportTarget, string> = {
  profile: "profile",
  post: "post",
  comment: "comment",
  message: "message",
  project: "project",
  class: "class",
  event: "event",
  article: "article",
  review: "review",
};

const REASONS = [
  { value: "harassment", label: "Harassment, bullying or hate" },
  { value: "inappropriate", label: "Sexual, violent or inappropriate" },
  { value: "spam", label: "Spam or a scam" },
  { value: "fake", label: "Fake, misleading or impersonation" },
  { value: "other", label: "Something else" },
] as const;

/**
 * "Report" for any piece of content or a profile (supabase/moderation.sql,
 * report_content). Opens a small sheet: pick a reason, optionally say more,
 * send. Admins see it in /admin/reports. Required for the App Store
 * (guideline 1.2).
 */
export function ReportDialog({
  targetType,
  targetId,
  compact = false,
  className,
}: {
  targetType: ReportTarget;
  targetId: string;
  /** Icon-only trigger, for tight rows like comments and feed posts. */
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    // Reset after the sheet is gone, so a second report starts fresh.
    setTimeout(() => {
      setReason(null);
      setDetails("");
      setSent(false);
      setError(null);
    }, 150);
  }

  function send() {
    if (!reason) return;
    setError(null);
    startTransition(async () => {
      const { error: rpcError } = await createClient().rpc("report_content", {
        p_type: targetType,
        p_id: targetId,
        p_reason: reason,
        p_details: details.trim() || null,
      });
      if (rpcError) {
        setError(rpcError.message || "Couldn’t send the report. Please try again.");
        return;
      }
      setSent(true);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={compact ? `Report this ${NOUN[targetType]}` : undefined}
        className={cn(
          "focus-ring inline-flex items-center gap-1.5 rounded-md text-text-tertiary transition-colors hover:text-foreground",
          compact ? "p-1.5" : "px-2 py-1 text-sm font-medium",
          className
        )}
      >
        <Flag className="size-3.5" aria-hidden />
        {!compact && "Report"}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={close}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="report-title" className="text-lg font-bold">
                {sent ? "Thanks for telling us" : `Report this ${NOUN[targetType]}`}
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="focus-ring rounded-md p-1 text-text-tertiary hover:text-foreground"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {sent ? (
              <div className="flex flex-col gap-4">
                <p className="flex items-start gap-2 text-[15px] text-text-secondary">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  Our team will review it. If it breaks our community rules,
                  we&rsquo;ll remove it. You can also block this person from
                  their profile.
                </p>
                <Button type="button" onClick={close} className="h-11">
                  Done
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1 text-sm text-text-secondary">
                    What&rsquo;s wrong with it?
                  </legend>
                  {REASONS.map((r) => (
                    <label
                      key={r.value}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 text-[15px]",
                        reason === r.value
                          ? "border-accent bg-accent/10"
                          : "border-border"
                      )}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        value={r.value}
                        checked={reason === r.value}
                        onChange={() => setReason(r.value)}
                        className="accent-accent"
                      />
                      {r.label}
                    </label>
                  ))}
                </fieldset>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Anything else we should know? (optional)"
                  className="rounded-lg border border-border bg-transparent px-3 py-2 text-[15px] outline-none focus:border-accent"
                />
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button
                  type="button"
                  onClick={send}
                  disabled={!reason || pending}
                  className="h-11"
                >
                  {pending && <Loader2 className="size-4 animate-spin" />}
                  Send report
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
