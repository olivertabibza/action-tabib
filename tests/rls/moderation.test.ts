import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  ADMIN_KEY,
  ADMIN_PASSWORD,
  getProfileId,
  signInAs,
} from "../helpers/auth";

/**
 * Report, block and admin moderation (supabase/moderation.sql), asserted with
 * the anon key as seed accounts.
 *
 *   - actor-2 reports and blocks composer-1. The seed gives this pair no
 *     follows, connections or conversation, so blocking (which removes those)
 *     changes nothing other tests rely on.
 *   - Admin checks need seed-admin-1 (SEED_ADMIN_PASSWORD) and skip without it.
 *
 * CLEANUP: actor-2's block is removed, and an admin deletes the reports this
 * file filed.
 */

const REPORTER = "actor-2";
const TARGET = "composer-1";
const HAS_ADMIN = !!ADMIN_PASSWORD;
const NO_ADMIN = "skipped: SEED_ADMIN_PASSWORD is unset";

let reporter: SupabaseClient, target: SupabaseClient;
let admin: SupabaseClient | null = null;
let reporterId: string, targetId: string;

const anon = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

beforeAll(async () => {
  [reporter, target] = await Promise.all([signInAs(REPORTER), signInAs(TARGET)]);
  [reporterId, targetId] = await Promise.all([getProfileId(REPORTER), getProfileId(TARGET)]);
  if (HAS_ADMIN) admin = await signInAs(ADMIN_KEY);
  else console.warn(`[moderation] Admin checks ${NO_ADMIN}.`);
});

afterAll(async () => {
  await reporter.from("blocks").delete().eq("blocker_id", reporterId);
  if (admin) await admin.from("reports").delete().eq("reporter_id", reporterId);
});

describe("reports", () => {
  test("a) a member reports a profile; reporting it again is a no-op", async () => {
    const args = { p_type: "profile", p_id: targetId, p_reason: "spam", p_details: "test" };
    expect((await reporter.rpc("report_content", args)).error).toBeNull();
    expect((await reporter.rpc("report_content", args)).error).toBeNull();
  });

  test("b) only admins read reports", async () => {
    const { data } = await reporter.from("reports").select("id");
    expect(data ?? []).toEqual([]);
    const { data: anonData } = await anon().from("reports").select("id");
    expect(anonData ?? []).toEqual([]);
  });

  test("c) can't report while signed out, your own profile, or something that doesn't exist", async () => {
    const { error: signedOut } = await anon().rpc("report_content", {
      p_type: "profile", p_id: targetId, p_reason: "spam",
    });
    expect(signedOut).not.toBeNull();
    const { error: self } = await reporter.rpc("report_content", {
      p_type: "profile", p_id: reporterId, p_reason: "spam",
    });
    expect(self?.message).toMatch(/your own/);
    const { error: missing } = await reporter.rpc("report_content", {
      p_type: "post", p_id: "00000000-0000-4000-8000-000000000000", p_reason: "spam",
    });
    expect(missing).not.toBeNull();
  });

  test("d) members can't use the admin actions", async () => {
    const r1 = await reporter.rpc("admin_remove_content", {
      p_type: "post", p_id: "00000000-0000-4000-8000-000000000000",
    });
    const r2 = await reporter.rpc("admin_delete_user", { p_user: targetId });
    const r3 = await reporter.rpc("admin_set_report_status", {
      p_report: "00000000-0000-4000-8000-000000000000", p_status: "dismissed",
    });
    for (const r of [r1, r2, r3]) expect(r.error?.message).toMatch(/Admins only/);
  });

  test.skipIf(!HAS_ADMIN)(
    `e) an admin sees exactly one open report and can dismiss it${HAS_ADMIN ? "" : ` (${NO_ADMIN})`}`,
    async () => {
      const { data } = await admin!
        .from("reports")
        .select("id, status, target_owner_id")
        .eq("reporter_id", reporterId)
        .eq("target_id", targetId)
        .eq("status", "open");
      expect(data).toHaveLength(1);
      expect(data![0].target_owner_id).toBe(targetId);
      const { error } = await admin!.rpc("admin_set_report_status", {
        p_report: data![0].id, p_status: "dismissed",
      });
      expect(error).toBeNull();
    }
  );
});

describe("blocks", () => {
  test("f) blocking: listed for the blocker, invisible to the blocked person", async () => {
    expect((await reporter.rpc("block_user", { p_user: targetId })).error).toBeNull();
    const { data: mine } = await reporter.rpc("my_blocked");
    expect((mine as { id: string }[]).map((r) => r.id)).toContain(targetId);
    const { data: theirs } = await target.from("blocks").select("blocker_id");
    expect(theirs ?? []).toEqual([]);
  });

  test("g) a block works both ways and stops messaging in both directions", async () => {
    const { data: both } = await target.rpc("is_blocked_between", {
      p_a: targetId, p_b: reporterId,
    });
    expect(both).toBe(true);
    const { error: fromBlocked } = await target.rpc("open_conversation", { p_other: reporterId });
    expect(fromBlocked?.message).toMatch(/can't message/);
    const { error: fromBlocker } = await reporter.rpc("open_conversation", { p_other: targetId });
    expect(fromBlocker?.message).toMatch(/can't message/);
  });

  test("h) you can't block yourself; unblocking lifts it", async () => {
    const { error } = await reporter.rpc("block_user", { p_user: reporterId });
    expect(error).not.toBeNull();
    await reporter.from("blocks").delete().eq("blocker_id", reporterId).eq("blocked_id", targetId);
    const { data } = await reporter.rpc("is_blocked_between", { p_a: reporterId, p_b: targetId });
    expect(data).toBe(false);
  });
});
