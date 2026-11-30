-- ============================================================================
-- Status & privilege guards (Phase 1a; auto-approve added in Phase 1b)
-- ----------------------------------------------------------------------------
-- Safe to run more than once (create or replace / drop-then-create). Additive:
-- no tables, columns or policies change.
--
-- Run this in the Supabase SQL editor, AFTER marketplace.sql
-- (profiles.application_status), admin.sql (is_admin, profiles.is_admin),
-- content.sql + content-review.sql (events, articles), classes.sql,
-- platform-settings.sql (auto_approve_enabled), demo-guests.sql
-- (is_demo_guest, demo_mode_enabled, demo_guest_profile) AND invites.sql
-- (invited_pro_status). Re-run it after platform-settings.sql if you ran it
-- before Phase 1b, and after invites.sql.
--
-- Why: RLS decides WHICH ROWS a caller may write, never WHICH COLUMNS. So
--   * "Users can insert / update their own profile" let any signed-in user set
--     their own is_admin = true or application_status = 'approved';
--   * "Approved members create own …" and "Authors update own …" let any
--     approved pro create or edit its own class, event or article straight to
--     status = 'published', skipping review.
-- Both were proven live by tests/rls/status-guards.test.ts before this file.
-- The fix follows projects_guard_staff_pick (project-roles.sql): a BEFORE
-- trigger, the only place the old value can be restored, since WITH CHECK
-- never sees OLD.
--
-- Two callers may still set these columns:
--   * an admin, via is_admin() (admin.sql) — the /admin approve/publish actions;
--   * a trusted backend context with NO end user attached — auth.uid() is null
--     there, which covers scripts/seed.ts (service role) and hand-run SQL such
--     as admin.sql's bootstrap.
-- The null-uid arm is not a hole: anon also has a null auth.uid(), but every
-- INSERT/UPDATE policy on these four tables requires id = auth.uid(),
-- created_by = auth.uid() or is_admin(), so an anon caller can never get a row
-- as far as these triggers.
--
-- Auto-approve (Phase 1b): when an admin turns on the matching switch in
-- public.platform_settings, a NEW row skips review — an invited professional's
-- profile lands 'approved', a class/event/article lands 'published'. Consumers
-- are never auto-approved. Edits are unaffected: an author can still never
-- move the status of an existing row, switch or no switch.
--
-- Invites (invites.sql): a professional applies with an invite or lands on the
-- waitlist. invited_pro_status() decides: 'pending' (or 'approved' with the
-- switch on) when they've claimed an invite, 'waitlisted' when not. The one
-- move an owner's own UPDATE can make is off the waitlist, and only once
-- they've claimed an invite (claim_invite).
-- ============================================================================


-- ── 1. profiles: is_admin, application_status, account_type ─────────────────
-- A new profile always starts as a non-admin. A consumer starts 'pending' (the
-- value onboarding sends); a professional gets invited_pro_status(): 'pending'
-- with a claimed invite ('approved' if the pro-applications switch is on),
-- 'waitlisted' without one. On UPDATE all three columns are put back to their
-- stored values, except that a waitlisted professional who has since claimed
-- an invite moves into review; every other column (display_name, headline,
-- bio, …) stays editable by its owner.
--
-- An anonymous caller (Supabase anonymous sign-in, from /demo) is a demo
-- guest: its new profile is an approved professional named "Guest N" while
-- demo mode is on, and the insert is refused while it is off. is_demo_guest is
-- false for everyone else and locked on UPDATE (demo-guests.sql).
--
-- account_type is locked on UPDATE only. Onboarding legitimately chooses
-- 'professional' or 'consumer' at INSERT, but switching afterwards would let a
-- consumer join the applications queue without applying (and be swept up by a
-- bulk approve), so only an admin may change it once the row exists.
create or replace function public.profiles_guard_privileged()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.is_admin := false;
    -- Demo guests (demo-guests.sql): only an anonymous sign-in, and only while
    -- demo mode is on. Everything privileged comes from here, not the client.
    if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
      if not public.demo_mode_enabled() then
        raise exception 'Guest accounts are only open during a live demo.'
          using errcode = '42501';
      end if;
      select g.display_name, g.role, g.skills, g.headline, g.bio
        into new.display_name, new.role, new.skills, new.headline, new.bio
        from public.demo_guest_profile() g;
      new.account_type := 'professional';
      new.application_status := 'approved';
      new.is_demo_guest := true;
      return new;
    end if;
    new.is_demo_guest := false;
    if new.account_type = 'professional' then
      new.application_status := public.invited_pro_status(new.id);
    else
      new.application_status := 'pending';
    end if;
  else
    new.is_admin := old.is_admin;
    new.application_status := old.application_status;
    new.account_type := old.account_type;
    new.is_demo_guest := old.is_demo_guest;
    if old.account_type = 'professional'
       and old.application_status = 'waitlisted' then
      new.application_status := public.invited_pro_status(old.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_privileged on public.profiles;
create trigger profiles_guard_privileged
  before insert or update on public.profiles
  for each row execute function public.profiles_guard_privileged();


-- ── 2. classes / events / articles: status is admin-only ────────────────────
-- One function for all three tables: each has the same status column with the
-- same meaning ('pending' → admin review → 'published' / 'rejected'). A new
-- row enters the review queue unless that table's switch is on (tg_table_name
-- is the switch kind); an author's edit never moves it.
create or replace function public.content_guard_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_admin() or auth.uid() is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if public.auto_approve_enabled(tg_table_name) then
      new.status := 'published';
    else
      new.status := 'pending';
    end if;
  else
    new.status := old.status;
  end if;
  return new;
end;
$$;

drop trigger if exists classes_guard_status on public.classes;
create trigger classes_guard_status
  before insert or update on public.classes
  for each row execute function public.content_guard_status();

drop trigger if exists events_guard_status on public.events;
create trigger events_guard_status
  before insert or update on public.events
  for each row execute function public.content_guard_status();

drop trigger if exists articles_guard_status on public.articles;
create trigger articles_guard_status
  before insert or update on public.articles
  for each row execute function public.content_guard_status();
