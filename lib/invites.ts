/**
 * Invite links (supabase/invites.sql). The code is 16 lowercase hex
 * characters made by the database; anything else is never sent to it.
 */
export const INVITE_CODE_RE = /^[0-9a-f]{16}$/;

export function isInviteCode(value: unknown): value is string {
  return typeof value === "string" && INVITE_CODE_RE.test(value);
}

/** The text that goes with a link when a member texts or shares it. */
export function inviteMessage(url: string) {
  return `I'd like you on Action, the private network for actors, writers and filmmakers. Here's your invite (it works once): ${url}`;
}
