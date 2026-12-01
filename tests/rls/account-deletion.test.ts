import { describe, expect, test } from "vitest";
import { createClient } from "@supabase/supabase-js";

/**
 * delete_my_account() (supabase/account-deletion.sql), with the anon key.
 *
 * A throwaway user is made with an anonymous sign-in (anonymous sign-ins are
 * on in the test project; demo-guests.test.ts relies on that too), deletes
 * itself, and is gone. No seed account is touched.
 */

const fresh = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

describe("account deletion", () => {
  test("a) signed out, nothing can be deleted", async () => {
    const { error } = await fresh().rpc("delete_my_account");
    expect(error).not.toBeNull();
  });

  test("b) a signed-in user deletes their own account, and it's gone", async () => {
    const client = fresh();
    const { data: signIn, error: signInError } = await client.auth.signInAnonymously();
    expect(signInError).toBeNull();
    const userId = signIn.user!.id;

    const { error } = await client.rpc("delete_my_account");
    expect(error).toBeNull();

    // The session's user no longer exists on the server.
    const { data: after } = await client.auth.getUser();
    expect(after.user?.id).not.toBe(userId);
  });
});
