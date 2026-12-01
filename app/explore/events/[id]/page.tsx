import { ReportDialog } from "@/components/ReportDialog";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, MapPin } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { viewerTimeZone } from "@/lib/datetime";
import { resolveBackLink } from "@/lib/back-link";
import { publicPeople } from "@/lib/public-people";
import { titleCase } from "@/lib/marketplace";
import { eventTypeLabel } from "@/lib/content";
import { Avatar } from "@/components/Avatar";
import { RsvpButton } from "../rsvp-button";
import { SaveButton } from "../../saved/save-button";

// Tab and history title: the event's own name (UX B-32). RLS applies, so
// anything the viewer can't see falls back to "Event".
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("events")
    .select("title")
    .eq("id", id)
    .maybeSingle();
  return { title: data?.title || "Event" };
}

// PUBLIC page — no shell, no auth redirect. Published events are open-access
// (RLS exposes published rows to anon), so logged-out fans can view them. We
// still fetch the viewer (if any) to allow the host/admin to preview a draft.

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Back-link target depends on the viewer: this page is public and shell-less,
  // and /explore (the Pro Explore tab) redirects any non-approved-pro away — so
  // sending a fan there bounces them to Pro home, and sending an anon there
  // forces a login on an open-access page. Approved pros → Pro Explore; fans →
  // the Fan app's Explore; logged-out → the landing page. This is the fallback:
  // when the viewer arrived from another in-app page we send them back there
  // instead (resolveBackLink, via the referer).
  let fallbackHref = "/";
  let fallbackLabel = "Back";
  if (user) {
    const { data: viewer } = await supabase
      .from("profiles")
      .select("account_type, application_status")
      .eq("id", user.id)
      .maybeSingle();
    if (
      viewer?.account_type === "professional" &&
      viewer?.application_status === "approved"
    ) {
      fallbackHref = "/explore";
      fallbackLabel = "Back to Explore";
    } else {
      fallbackHref = "/fan/events";
      fallbackLabel = "Back to events";
    }
  }
  const { href: backHref, label: backLabel } = await resolveBackLink(
    `/explore/events/${id}`,
    { href: fallbackHref, label: fallbackLabel }
  );

  const { data: event } = await supabase
    .from("events")
    .select(
      "id, title, description, venue, event_type, starts_at, status, created_by"
    )
    .eq("id", id)
    .maybeSingle();

  if (!event) {
    notFound();
  }

  // Published is public. A non-published event is visible only to its host or an
  // admin (RLS already enforces this on read; this is the in-app echo).
  const isHost = !!user && event.created_by === user.id;
  let isAdmin = false;
  if (user && !isHost && event.status !== "published") {
    const { data: me } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    isAdmin = !!me?.is_admin;
  }
  if (event.status !== "published" && !isHost && !isAdmin) {
    notFound();
  }

  // Attendee count is public (view is readable by anon); the viewer's own RSVP
  // state only exists for a logged-in user.
  const { data: countRow } = await supabase
    .from("event_rsvp_counts")
    .select("rsvp_count")
    .eq("event_id", id)
    .maybeSingle();
  const rsvpCount = Number(countRow?.rsvp_count ?? 0);

  let hasRsvped = false;
  let initialSaved = false;
  if (user) {
    const { data: myRsvp } = await supabase
      .from("event_rsvps")
      .select("id")
      .eq("event_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    hasRsvped = !!myRsvp;

    const { data: mySave } = await supabase
      .from("saved_items")
      .select("id")
      .eq("user_id", user.id)
      .eq("item_type", "event")
      .eq("item_id", id)
      .maybeSingle();
    initialSaved = !!mySave;
  }

  const host = (await publicPeople(supabase, [event.created_by])).get(
    event.created_by
  );
  const hostName = host?.display_name || "the Action team";
  const tz = await viewerTimeZone();
  const starts = new Date(event.starts_at);
  const dateLine = starts.toLocaleDateString(undefined, {
    timeZone: tz,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeLine = starts.toLocaleTimeString(undefined, {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
      <Link
        href={backHref}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {backLabel}
      </Link>

      <p className="text-sm font-medium text-brand">
        {eventTypeLabel(event.event_type)}
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        {event.title}
      </h1>
      {user && !isHost && (
        <ReportDialog targetType="event" targetId={event.id} className="-ml-2 mt-1" />
      )}

      <div className="mt-6 flex flex-col gap-3 text-sm">
        <span className="inline-flex items-center gap-2">
          <CalendarDays className="size-4 text-brand" />
          {dateLine}
        </span>
        <span className="inline-flex items-center gap-2">
          <Clock className="size-4 text-brand" />
          {timeLine}
        </span>
        <span className="inline-flex items-center gap-2">
          <MapPin className="size-4 text-brand" />
          {event.venue || "Virtual"}
        </span>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Avatar
          name={hostName}
          photoPath={host?.avatar_path}
          className="size-9"
        />
        <p className="text-sm">
          <span className="text-muted-foreground">Hosted by </span>
          <span className="font-medium">{hostName}</span>
          {host?.role ? (
            <span className="text-muted-foreground">
              {" "}
              · {titleCase(host.role)}
            </span>
          ) : null}
        </p>
      </div>

      {event.description && (
        <p className="mt-8 whitespace-pre-wrap text-base leading-relaxed text-foreground/90">
          {event.description}
        </p>
      )}

      <div className="mt-8 flex items-center gap-3">
        <RsvpButton
          eventId={event.id}
          initialRsvped={hasRsvped}
          rsvpCount={rsvpCount}
          loggedIn={!!user}
          size="lg"
        />
        <SaveButton
          itemType="event"
          itemId={event.id}
          initialSaved={initialSaved}
          loggedIn={!!user}
        />
      </div>
    </main>
  );
}
