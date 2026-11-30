-- ============================================================================
-- Invites: industry professionals join by invite (modeled on Instinct)
-- ----------------------------------------------------------------------------
-- Safe to run more than once. Additive: one new table, one widened CHECK, new
-- functions and policies.
--
-- Run this in the Supabase SQL editor AFTER admin.sql (is_admin),
-- platform-settings.sql (auto_approve_enabled) and demo-guests.sql
-- (is_demo_guest), and BEFORE status-guards.sql, whose profiles guard calls
-- invited_pro_status() below. Then re-run status-guards.sql.
--
-- How it works (decision 2026-11-30: "invite, then review"):
--   * Each approved pro gets INVITE_LIMIT private links (admins: unlimited).
--     A link is single-use. An unused link can be deleted to free its slot.
--   * Someone who signs up through a link claims it (claim_invite) before their
--     professional profile is created, and lands in the review queue
--     ('pending'), or straight in if the pro auto-approve switch is on.
--   * Without an invite, a professional application lands 'waitlisted'. An
--     admin can move it into review or approve it, and a waitlisted person who
--     later gets a link can redeem it and moves into review themselves.
--   * Fans are unaffected: open sign-up, as before.
-- The status itself is set by profiles_guard_privileged (status-guards.sql),
-- the one place that writes application_status for non-admins.
-- ============================================================================


-- ── 1. 'waitlisted' application status ─────────────────────────────────────
alter table public.profiles
  drop constraint if exists profiles_application_status_check;
alter table public.profiles
  add constraint profiles_application_status_check
  check (application_status in ('pending', 'approved', 'rejected', 'waitlisted'));


-- ── 2. invites ──────────────────────────────────────────────────────────────
-- code: the private token in the link (/invite/<code>), always made here.
-- opened_at: first time the link was opened in a browser (set from the page's
--   script, so message-preview robots that fetch the link don't count).
-- claimed_by / claimed_at: who signed up with it. One invite per person.
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default substr(md5(gen_random_uuid()::text), 1, 16),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  claimed_by uuid unique references auth.users (id) on delete set null,
  claimed_at timestamptz
);

create index if not exists invites_inviter_idx on public.invites (inviter_id);

alter table public.invites enable row level security;


-- ── 3. helpers ──────────────────────────────────────────────────────────────
-- How many links an approved pro may hold at once (used or not). Admins have
-- no limit.
create or replace function public.invite_limit()
returns integer
language sql
immutable
as $$ select 5 $$;

-- Approved, non-guest professionals and admins may invite.
create or replace function public.can_invite()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.account_type = 'professional'
      and p.application_status = 'approved'
      and not coalesce(p.is_demo_guest, false)
  );
$$;

-- Links the caller can still create; null means unlimited (admins).
create or replace function public.invites_left()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.is_admin() then null
    when not public.can_invite() then 0
    else greatest(0, public.invite_limit() - (
      select count(*)::integer from public.invites i where i.inviter_id = auth.uid()
    ))
  end;
$$;

-- The application status a professional gets from their invite: into review
-- (or approved, if the pro auto-approve switch is on) with a claimed invite,
-- the waitlist without one. Called by profiles_guard_privileged.
create or replace function public.invited_pro_status(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not exists (select 1 from public.invites i where i.claimed_by = p_user)
      then 'waitlisted'
    when public.auto_approve_enabled('pro_applications') then 'approved'
    else 'pending'
  end;
$$;

revoke execute on function public.can_invite() from public, anon;
grant execute on function public.can_invite() to authenticated;
revoke execute on function public.invites_left() from public, anon;
grant execute on function public.invites_left() to authenticated;
revoke execute on function public.invited_pro_status(uuid) from public, anon;
grant execute on function public.invited_pro_status(uuid) to authenticated, service_role;


-- ── 4. policies + guard ─────────────────────────────────────────────────────
-- Inviters see and manage their own links; admins see all. Nobody updates a
-- row directly: opening and claiming go through the functions below.
drop policy if exists "Inviters read own invites" on public.invites;
create policy "Inviters read own invites" on public.invites
  for select to authenticated
  using (inviter_id = auth.uid() or public.is_admin());

drop policy if exists "Approved pros create invites" on public.invites;
create policy "Approved pros create invites" on public.invites
  for insert to authenticated
  with check (inviter_id = auth.uid() and public.can_invite());

drop policy if exists "Inviters delete unused invites" on public.invites;
create policy "Inviters delete unused invites" on public.invites
  for delete to authenticated
  using ((inviter_id = auth.uid() and claimed_by is null) or public.is_admin());

-- On insert the server makes the code and the tracking columns start empty,
-- whatever the client sent, and the per-pro limit is enforced.
create or replace function public.invites_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.code := substr(md5(gen_random_uuid()::text), 1, 16);
  new.created_at := now();
  new.opened_at := null;
  new.claimed_by := null;
  new.claimed_at := null;
  if auth.uid() is not null and not public.is_admin() and (
    select count(*) from public.invites i where i.inviter_id = new.inviter_id
  ) >= public.invite_limit() then
    raise exception 'You''ve used all % of your invites.', public.invite_limit()
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists invites_guard_insert on public.invites;
create trigger invites_guard_insert
  before insert on public.invites
  for each row execute function public.invites_guard_insert();

revoke execute on function public.invites_guard_insert() from public, anon, authenticated;


-- ── 5. the invite page ──────────────────────────────────────────────────────
-- What /invite/<code> shows, to anyone with the link: who sent it and whether
-- it's still open. No row for an unknown code.
create or replace function public.invite_preview(p_code text)
returns table (inviter_name text, inviter_role text, inviter_avatar text, status text)
language sql
stable
security definer
set search_path = public
as $$
  select p.display_name, p.role, p.avatar_path,
         case when i.claimed_by is null then 'open' else 'used' end
  from public.invites i
  join public.profiles p on p.id = i.inviter_id
  where i.code = p_code;
$$;

-- Called from the page's script when a person (not a link-preview robot)
-- opens the link. Only the first open is recorded.
create or replace function public.mark_invite_opened(p_code text)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update public.invites set opened_at = now()
  where code = p_code and opened_at is null;
$$;

revoke execute on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;
revoke execute on function public.mark_invite_opened(text) from public;
grant execute on function public.mark_invite_opened(text) to anon, authenticated;


-- ── 6. claiming ─────────────────────────────────────────────────────────────
-- The signed-in caller takes the invite. Allowed before their profile exists
-- (onboarding claims, then creates the professional profile) or while they're
-- on the waitlist (they move into review). Returns null on success, otherwise
-- a message to show.
create or replace function public.claim_invite(p_code text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.invites%rowtype;
  v_profile public.profiles%rowtype;
  v_has_profile boolean;
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return 'Sign in to use this invite.';
  end if;

  select * into v_invite from public.invites where code = p_code for update;
  if not found then
    return 'This invite link isn''t valid.';
  end if;
  if v_invite.claimed_by = v_uid then
    return null; -- already yours
  end if;
  if v_invite.claimed_by is not null then
    return 'This invite has already been used.';
  end if;
  if v_invite.inviter_id = v_uid then
    return 'This is your own invite. Send it to someone else.';
  end if;
  if exists (select 1 from public.invites where claimed_by = v_uid) then
    return 'You''ve already joined with an invite.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  v_has_profile := found;
  if v_has_profile and not (
    v_profile.account_type = 'professional'
    and v_profile.application_status = 'waitlisted'
  ) then
    return 'You already have an Action account.';
  end if;

  update public.invites
    set claimed_by = v_uid, claimed_at = now()
    where id = v_invite.id;

  -- On the waitlist: the profiles guard moves them into review now that the
  -- invite is theirs (invited_pro_status).
  if v_has_profile then
    update public.profiles set application_status = 'pending' where id = v_uid;
  end if;
  return null;
end;
$$;

revoke execute on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;


-- ── 7. an inviter's own list ───────────────────────────────────────────────
-- The caller's links with how far each got. The invitee's name is shown once
-- they've joined; their status is only "applied" or "approved" (a rejection is
-- between them and the reviewers).
create or replace function public.my_invites()
returns table (
  id uuid,
  code text,
  created_at timestamptz,
  opened_at timestamptz,
  claimed_at timestamptz,
  invitee_name text,
  invitee_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, i.code, i.created_at, i.opened_at, i.claimed_at,
         p.display_name,
         case
           when i.claimed_by is null then null
           when p.application_status = 'approved' then 'approved'
           else 'applied'
         end
  from public.invites i
  left join public.profiles p on p.id = i.claimed_by
  where i.inviter_id = auth.uid()
  order by i.created_at desc;
$$;

revoke execute on function public.my_invites() from public, anon;
grant execute on function public.my_invites() to authenticated;
