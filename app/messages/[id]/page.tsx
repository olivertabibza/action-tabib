import { ReportDialog } from "@/components/ReportDialog";
import { BlockButton } from "@/components/BlockButton";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { titleCase } from "@/lib/marketplace";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/Avatar";
import { Composer } from "../composer";
import { RequestButtons } from "../request-buttons";
import { ThreadMessages } from "../thread-live";

export const metadata: Metadata = { title: "Messages" };

// Gated + shelled by app/messages/layout.tsx. The thread between me and the
// other party: header links to their profile, messages oldest→newest, composer
// pinned at the bottom (or Accept/Ignore if I haven't accepted the request yet).

// The newest messages load first; "Show earlier messages" adds a page at a time
// (audit ENG F09: a long thread used to load every message ever sent).
const PAGE = 50;
const MAX_SHOWN = 1000;

export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ show?: string }>;
}) {
  const { id } = await params;
  const requested = Number((await searchParams).show);
  const show = Number.isFinite(requested)
    ? Math.min(Math.max(Math.floor(requested), PAGE), MAX_SHOWN)
    : PAGE;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  // The pair — RLS only returns it if I'm a party. Gives me the other party's id
  // even if THEY ignored (deleted their participant row); I can still read the
  // history, I just can't send (the DB blocks that).
  const { data: conv, error: convError } = await supabase
    .from("conversations")
    .select("user_a, user_b")
    .eq("id", id)
    .maybeSingle();
  // A failed load goes to the error boundary (app/messages/error.tsx), not 404.
  if (convError) throw new Error(`Thread load failed: ${convError.message}`);
  if (!conv) {
    notFound();
  }

  // My own participant row. Missing = I ignored this thread (or was never in it)
  // → it isn't mine to view.
  const { data: mine, error: mineError } = await supabase
    .from("conversation_participants")
    .select("accepted")
    .eq("conversation_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (mineError) throw new Error(`Thread load failed: ${mineError.message}`);
  if (!mine) {
    notFound();
  }

  const otherId =
    conv.user_a === user.id ? (conv.user_b as string) : (conv.user_a as string);

  const { data: other } = await supabase
    .from("profiles")
    .select("display_name, role, avatar_path")
    .eq("id", otherId)
    .maybeSingle();
  const otherName = other?.display_name || "A member";

  // Newest first so the limit keeps the latest ones; one extra row tells us
  // whether there's anything earlier. Shown oldest→newest below.
  const { data: newestFirst, error: messagesError } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(show + 1);
  // Otherwise a failed load would read as "No messages yet. Say hello."
  if (messagesError)
    throw new Error(`Thread load failed: ${messagesError.message}`);
  const hasEarlier = (newestFirst ?? []).length > show;
  const messages = (newestFirst ?? []).slice(0, show).reverse();

  return (
    // Exactly one screen: below the 68px header and, on phones, above the 70px
    // tab bar, so the composer is always visible (audit PX F18). The message
    // list scrolls inside it.
    <main className="flex h-[calc(100dvh-68px-70px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col px-4 py-4 sm:h-[calc(100dvh-68px-env(safe-area-inset-top))]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border pb-3">
        <Link
          href="/messages"
          aria-label="Back to messages"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <Link href={`/profile/${otherId}`} className="flex items-center gap-3">
          <Avatar
            name={otherName}
            photoPath={other?.avatar_path}
            className="size-9"
          />
          <span>
            <span className="font-semibold">{otherName}</span>
            {other?.role ? (
              <span className="ml-1 text-sm text-muted-foreground">
                · {titleCase(other.role)}
              </span>
            ) : null}
          </span>
        </Link>
        {/* moderation.sql: report or block the other person from the thread. */}
        <div className="ml-auto flex shrink-0 items-center">
          <ReportDialog targetType="profile" targetId={otherId} compact />
          <BlockButton
            userId={otherId}
            name={other?.display_name ?? null}
            initialBlocked={false}
            afterBlockHref="/messages"
          />
        </div>
      </div>

      {/* Messages, oldest→newest. Live: see thread-live.tsx. */}
      <ThreadMessages
        conversationId={id}
        newestId={messages.at(-1)?.id ?? null}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto py-4"
      >
        {hasEarlier && (
          <Link
            href={`/messages/${id}?show=${show + PAGE}`}
            scroll={false}
            className="self-center rounded-full px-3 py-1.5 text-sm font-medium text-brand hover:bg-muted"
          >
            Show earlier messages
          </Link>
        )}
        {messages.length === 0 ? (
          <p className="m-auto max-w-xs text-center text-sm text-muted-foreground">
            No messages yet. Say hello.
          </p>
        ) : (
          messages.map((m) => {
            const mineMsg = m.sender_id === user.id;
            return (
              <div
                key={m.id}
                className={cn(
                  "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm",
                  mineMsg
                    ? "self-end bg-brand text-brand-foreground"
                    : "self-start bg-muted text-foreground"
                )}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            );
          })
        )}
      </ThreadMessages>

      {/* Composer, or Accept/Ignore if this is still a request to me */}
      <div className="border-t border-border pt-3">
        {mine.accepted ? (
          <Composer conversationId={id} />
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {otherName} sent you a message request. Accept to reply.
            </p>
            <RequestButtons conversationId={id} />
          </div>
        )}
      </div>
    </main>
  );
}
