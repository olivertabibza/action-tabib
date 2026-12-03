-- ============================================================================
-- Moderation: report, block, and admin removal
-- ----------------------------------------------------------------------------
-- The App Store requires apps with user-generated content to let people
-- report offensive content, block abusive users, and have the developer act
-- on reports quickly (guideline 1.2). Invite + review already filters who can
-- post; this adds the rest.
--
-- Safe to run more than once. Run AFTER admin.sql (is_admin), messages.sql,
-- comments.sql and social-feed.sql, and THEN re-run messages.sql,
-- comments.sql and social-feed.sql: open_conversation, the comment read
-- policy and the feed read policy call is_blocked_between() below.
--
-- Everything that changes more than one table goes through a function, so a
-- block or a removal happens in one transaction.
-- ============================================================================


-- ── 1. blocks ───────────────────────────────────────────────────────────────
-- A block works both ways: neither person sees the other's posts or comments,
-- and neither can start or continue a conversation with the other.
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

-- You see (and can remove) only the blocks you made. Blocking itself goes
-- through block_user() so its side effects happen together.
drop policy if exists "Read own blocks" on public.blocks;
create policy "Read own blocks" on public.blocks
  for select to authenticated using (blocker_id = auth.uid());

drop policy if exists "Remove own blocks" on public.blocks;
create policy "Remove own blocks" on public.blocks
  for delete to authenticated using (blocker_id = auth.uid());

-- True when either person has blocked the other. Used by the feed, comment
-- and messaging rules (social-feed.sql, comments.sql, messages.sql).
create or replace function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

revoke execute on function public.is_blocked_between(uuid, uuid) from public;
grant execute on function public.is_blocked_between(uuid, uuid) to anon, authenticated;

-- Block someone: record it, drop follows and connections both ways, and
-- leave our conversation (like Ignore in messages.sql: with my participant row
-- gone, they can't send to it, and open_conversation refuses while blocked).
create or replace function public.block_user(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Sign in to block someone.' using errcode = '42501';
  end if;
  if p_user is null or p_user = v_me then
    raise exception 'You can''t block yourself.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'That account doesn''t exist.';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (v_me, p_user)
  on conflict do nothing;

  delete from public.follows
  where (follower_id = v_me and following_id = p_user)
     or (follower_id = p_user and following_id = v_me);

  delete from public.connections
  where (requester_id = v_me and addressee_id = p_user)
     or (requester_id = p_user and addressee_id = v_me);

  delete from public.conversation_participants cp
  using public.conversations c
  where cp.conversation_id = c.id
    and cp.user_id = v_me
    and c.user_a = least(v_me, p_user)
    and c.user_b = greatest(v_me, p_user);
end;
$$;

-- The people I've blocked, for Profile → Blocked (they may not be approved
-- pros, so their names aren't otherwise readable).
create or replace function public.my_blocked()
returns table (id uuid, display_name text, avatar_path text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.display_name, p.avatar_path, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

revoke execute on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
revoke execute on function public.my_blocked() from public, anon;
grant execute on function public.my_blocked() to authenticated;


-- ── 2. reports ──────────────────────────────────────────────────────────────
-- What was reported, whose it is, why, and what admins did about it. Only
-- admins read reports; people file them through report_content().
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in (
    'profile', 'post', 'comment', 'message', 'project', 'class', 'event',
    'article', 'review'
  )),
  target_id uuid not null,
  -- Kept (as null) if that account is later deleted, so the record stays.
  target_owner_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in (
    'spam', 'harassment', 'inappropriate', 'fake', 'other'
  )),
  details text check (details is null or char_length(details) <= 1000),
  -- A copy of what was reported (text or title, first 500 characters), taken
  -- when it's filed: admins can't otherwise read private messages, and the
  -- content may be edited or deleted later.
  excerpt text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
alter table public.reports add column if not exists excerpt text;
create index if not exists reports_open_idx on public.reports (status, created_at);
-- One open report per person per thing; reporting again is a no-op.
create unique index if not exists reports_one_open_per_reporter
  on public.reports (reporter_id, target_type, target_id) where status = 'open';

alter table public.reports enable row level security;

drop policy if exists "Admins read reports" on public.reports;
create policy "Admins read reports" on public.reports
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins delete reports" on public.reports;
create policy "Admins delete reports" on public.reports
  for delete to authenticated using (public.is_admin());

-- File a report. The owner is looked up here, never taken from the client. A
-- message can be reported only by someone in its conversation.
create or replace function public.report_content(
  p_type text,
  p_id uuid,
  p_reason text,
  p_details text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_owner uuid;
  v_excerpt text;
begin
  if v_me is null or not exists (select 1 from public.profiles where id = v_me) then
    raise exception 'Sign in to report something.' using errcode = '42501';
  end if;

  v_owner := case p_type
    when 'profile' then (select id from public.profiles where id = p_id)
    when 'post' then (select actor_id from public.activity_events where id = p_id)
    when 'comment' then (select author_id from public.activity_comments where id = p_id)
    when 'message' then (
      select m.sender_id from public.messages m
      where m.id = p_id and public.in_conversation(m.conversation_id)
    )
    when 'project' then (select created_by from public.projects where id = p_id)
    when 'class' then (select created_by from public.classes where id = p_id)
    when 'event' then (select created_by from public.events where id = p_id)
    when 'article' then (select created_by from public.articles where id = p_id)
    when 'review' then (select reviewer_id from public.class_reviews where id = p_id)
  end;

  v_excerpt := left(case p_type
    when 'profile' then (select coalesce(display_name, '') || ' — ' || coalesce(headline, '') from public.profiles where id = p_id)
    when 'post' then (select body from public.activity_events where id = p_id)
    when 'comment' then (select body from public.activity_comments where id = p_id)
    when 'message' then (select body from public.messages where id = p_id)
    when 'project' then (select title from public.projects where id = p_id)
    when 'class' then (select title from public.classes where id = p_id)
    when 'event' then (select title from public.events where id = p_id)
    when 'article' then (select title from public.articles where id = p_id)
    when 'review' then (select body from public.class_reviews where id = p_id)
  end, 500);

  if v_owner is null then
    raise exception 'That content isn''t available to report.';
  end if;
  if v_owner = v_me then
    raise exception 'You can''t report your own content.';
  end if;

  insert into public.reports (reporter_id, target_type, target_id, target_owner_id, reason, details, excerpt)
  values (v_me, p_type, p_id, v_owner, p_reason, nullif(trim(p_details), ''), v_excerpt)
  on conflict do nothing;
end;
$$;

revoke execute on function public.report_content(text, uuid, text, text) from public, anon;
grant execute on function public.report_content(text, uuid, text, text) to authenticated;


-- ── 3. admin actions ────────────────────────────────────────────────────────
-- Remove one piece of reported content outright (classes, events, articles
-- and projects included; their enrollments, RSVPs, roles and applications go
-- with them) and close its open reports.
create or replace function public.admin_remove_content(p_type text, p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;

  case p_type
    when 'post' then delete from public.activity_events where id = p_id;
    when 'comment' then delete from public.activity_comments where id = p_id;
    when 'message' then delete from public.messages where id = p_id;
    when 'project' then delete from public.projects where id = p_id;
    when 'class' then delete from public.classes where id = p_id;
    when 'event' then delete from public.events where id = p_id;
    when 'article' then delete from public.articles where id = p_id;
    when 'review' then delete from public.class_reviews where id = p_id;
    else raise exception 'Remove a profile with admin_delete_user.';
  end case;

  update public.reports
    set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
    where target_type = p_type and target_id = p_id and status = 'open';
end;
$$;

-- Delete an abusive account and everything it made (same cascade as
-- account-deletion.sql), and close every open report about it. Admin
-- accounts can't be deleted this way. Their Storage files stay until cleaned
-- up from the dashboard.
create or replace function public.admin_delete_user(p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  if p_user = auth.uid() or exists (
    select 1 from public.profiles where id = p_user and is_admin
  ) then
    raise exception 'Admin accounts can''t be deleted here.';
  end if;

  update public.reports
    set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
    where (target_owner_id = p_user or (target_type = 'profile' and target_id = p_user))
      and status = 'open';

  delete from auth.users where id = p_user;
end;
$$;

-- Dismiss (no action needed), resolve (handled another way) or reopen.
create or replace function public.admin_set_report_status(p_report uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  update public.reports
    set status = p_status,
        resolved_at = case when p_status = 'open' then null else now() end,
        resolved_by = case when p_status = 'open' then null else auth.uid() end
    where id = p_report;
end;
$$;

revoke execute on function public.admin_remove_content(text, uuid) from public, anon;
grant execute on function public.admin_remove_content(text, uuid) to authenticated;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
revoke execute on function public.admin_set_report_status(uuid, text) from public, anon;
grant execute on function public.admin_set_report_status(uuid, text) to authenticated;
