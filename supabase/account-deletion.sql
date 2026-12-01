-- ============================================================================
-- Account deletion (App Store guideline 5.1.1(v): an app that lets people
-- sign up must let them delete their account inside the app)
-- ----------------------------------------------------------------------------
-- Safe to run more than once. Run after the rest of the schema.
--
-- Decision 2026-11-24: deleting an account removes everything the person made
-- (no "Deleted user" placeholders). Deleting the auth user does that: profiles
-- references auth.users ON DELETE CASCADE, and every table that points at a
-- profile cascades from it (posts, comments, reactions, projects and their
-- roles and applications, classes, enrollments, reviews, events, RSVPs,
-- articles, follows, connections, conversations and messages, saves, work
-- samples, endorsements, invites they sent). Invites they redeemed keep the
-- row with claimed_by set to null.
--
-- Files in Storage (avatars, portfolios, work_samples) aren't rows the
-- database can cascade to: the app removes them first, with the person's own
-- session, before calling this (app/profile/account-actions.ts).
-- ============================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to delete your account.' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
