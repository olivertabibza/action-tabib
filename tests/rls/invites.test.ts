import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  ADMIN_KEY,
  ADMIN_PASSWORD,
  getProfileId,
  signInAs,
} from "../helpers/auth";

/**
 * Invites (supabase/invites.sql + the profiles guard in status-guards.sql),
 * asserted with the anon key as seed accounts.
 *
 *   - editor-1 (approved pro) is the inviter.
 *   - composer-1 (approved pro) is "someone else".
 *   - director-2 (seeded PENDING pro) can't invite.
 *   - writer-2 (seeded PENDING pro) is RESERVED for this file: an admin puts it
 *     on the waitlist, it redeems editor-1's invite and moves into review.
 *
 * ADMIN: the waitlist test needs seed-admin-1 (SEED_ADMIN_PASSWORD) and skips
 * visibly without it.
 *
 * CLEANUP: every invite editor-1 holds is deleted before and after (an admin
 * deletes the claimed one), and writer-2 is put back to 'pending'.
 */

const INVITER = "editor-1";
const OTHER_PRO = "composer-1";
const PENDING = "director-2";
const WAITLISTER = "writer-2";
const HAS_ADMIN = !!ADMIN_PASSWORD;
const NO_ADMIN = "skipped: SEED_ADMIN_PASSWORD is unset";

let inviter: SupabaseClient, otherPro: SupabaseClient, pending: SupabaseClient;
let waitlister: SupabaseClient;
let admin: SupabaseClient | null = null;
let inviterId: string, waitlisterId: string;

const anon = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

async function createInvite(client: SupabaseClient, id: string) {
  return client
    .from("invites")
    .insert({ inviter_id: id, code: "chosen-by-client" })
    .select("id, code, opened_at, claimed_by")
    .single();
}

async function clearInvites() {
  // Unused links: the inviter can delete them. A claimed one needs an admin.
  await inviter.from("invites").delete().eq("inviter_id", inviterId);
  if (admin) await admin.from("invites").delete().eq("inviter_id", inviterId);
}

async function statusOf(client: SupabaseClient, id: string) {
  const { data } = await client
    .from("profiles")
    .select("application_status")
    .eq("id", id)
    .single();
  return data?.application_status as string | undefined;
}

beforeAll(async () => {
  [inviter, otherPro, pending, waitlister] = await Promise.all([
    signInAs(INVITER),
    signInAs(OTHER_PRO),
    signInAs(PENDING),
    signInAs(WAITLISTER),
  ]);
  [inviterId, waitlisterId] = await Promise.all([
    getProfileId(INVITER),
    getProfileId(WAITLISTER),
  ]);
  if (HAS_ADMIN) admin = await signInAs(ADMIN_KEY);
  else console.warn(`[invites] Waitlist test ${NO_ADMIN}.`);
  await clearInvites();
});

afterAll(async () => {
  await clearInvites();
  if (admin) {
    await admin
      .from("profiles")
      .update({ application_status: "pending" })
      .eq("id", waitlisterId);
  }
});

describe("invites", () => {
  test("a) an approved pro creates a link; the server makes the code", async () => {
    const { data, error } = await createInvite(inviter, inviterId);
    expect(error).toBeNull();
    expect(data!.code).not.toBe("chosen-by-client");
    expect(data!.code).toMatch(/^[0-9a-f]{16}$/);
    expect(data!.claimed_by).toBeNull();
  });

  test("b) only the inviter (or an admin) can read it; anon can't", async () => {
    const { data: own } = await inviter.from("invites").select("id").eq("inviter_id", inviterId);
    expect(own!.length).toBeGreaterThan(0);
    const { data: other } = await otherPro.from("invites").select("id").eq("inviter_id", inviterId);
    expect(other).toEqual([]);
    const { data: noOne } = await anon().from("invites").select("id");
    expect(noOne ?? []).toEqual([]);
  });

  test("c) a pending pro can't invite", async () => {
    const pendingId = await getProfileId(PENDING);
    const { error } = await createInvite(pending, pendingId);
    expect(error).not.toBeNull();
    const { data: left } = await pending.rpc("invites_left");
    expect(left).toBe(0);
  });

  test("d) a pro can't create a link in someone else's name", async () => {
    const { error } = await createInvite(otherPro, inviterId);
    expect(error).not.toBeNull();
  });

  test("e) the limit holds: 5 links, then no more", async () => {
    await clearInvites();
    for (let i = 0; i < 5; i++) {
      const { error } = await createInvite(inviter, inviterId);
      expect(error).toBeNull();
    }
    const { data: left } = await inviter.rpc("invites_left");
    expect(left).toBe(0);
    const { error } = await createInvite(inviter, inviterId);
    expect(error).not.toBeNull();
    await clearInvites();
  });

  test("f) anyone with the link sees who sent it; a bad code shows nothing", async () => {
    const { data: inv } = await createInvite(inviter, inviterId);
    const { data: preview, error } = await anon().rpc("invite_preview", { p_code: inv!.code });
    expect(error).toBeNull();
    expect(preview).toHaveLength(1);
    expect(preview![0].status).toBe("open");
    const { data: none } = await anon().rpc("invite_preview", { p_code: "0000000000000000" });
    expect(none).toEqual([]);

    await anon().rpc("mark_invite_opened", { p_code: inv!.code });
    const { data: after } = await inviter.from("invites").select("opened_at").eq("id", inv!.id).single();
    expect(after!.opened_at).not.toBeNull();
  });

  test("g) members can't claim: not the inviter, not an approved pro, not anon", async () => {
    const { data: inv } = await createInvite(inviter, inviterId);
    const { data: own } = await inviter.rpc("claim_invite", { p_code: inv!.code });
    expect(own).toMatch(/own invite/);
    const { data: member } = await otherPro.rpc("claim_invite", { p_code: inv!.code });
    expect(member).toMatch(/already have an Action account/);
    const { error: anonErr } = await anon().rpc("claim_invite", { p_code: inv!.code });
    expect(anonErr).not.toBeNull();
    const { data: row } = await inviter.from("invites").select("claimed_by").eq("id", inv!.id).single();
    expect(row!.claimed_by).toBeNull();
  });

  test("h) nobody updates an invite directly", async () => {
    const { data: inv } = await createInvite(inviter, inviterId);
    await inviter.from("invites").update({ claimed_by: inviterId }).eq("id", inv!.id);
    const { data: row } = await inviter.from("invites").select("claimed_by").eq("id", inv!.id).single();
    expect(row!.claimed_by).toBeNull();
  });

  test.skipIf(!HAS_ADMIN)(
    `i) a waitlisted applicant stays waitlisted, then an invite moves them into review${HAS_ADMIN ? "" : ` (${NO_ADMIN})`}`,
    async () => {
      await admin!.from("profiles").update({ application_status: "waitlisted" }).eq("id", waitlisterId);
      expect(await statusOf(waitlister, waitlisterId)).toBe("waitlisted");

      // Their own edits can't take them off the waitlist without an invite.
      await waitlister.from("profiles").update({ application_status: "pending" }).eq("id", waitlisterId);
      expect(await statusOf(waitlister, waitlisterId)).toBe("waitlisted");

      const { data: inv } = await createInvite(inviter, inviterId);
      const { data: msg, error } = await waitlister.rpc("claim_invite", { p_code: inv!.code });
      expect(error).toBeNull();
      expect(msg).toBeNull();
      // 'approved' only if the test project's pro auto-approve switch is on.
      expect(["pending", "approved"]).toContain(await statusOf(waitlister, waitlisterId));

      // Single use: nobody else can take it now.
      const { data: again } = await pending.rpc("claim_invite", { p_code: inv!.code });
      expect(again).toMatch(/already been used|already have an Action account/);

      // The inviter sees it was used, and by whom; they can't delete it now.
      const { data: list } = await inviter.rpc("my_invites");
      const used = (list as { id: string; invitee_status: string | null }[]).find((r) => r.id === inv!.id);
      expect(used!.invitee_status).not.toBeNull();
      await inviter.from("invites").delete().eq("id", inv!.id);
      const { data: still } = await inviter.from("invites").select("id").eq("id", inv!.id);
      expect(still).toHaveLength(1);
    }
  );
});
