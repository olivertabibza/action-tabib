"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

const BUCKETS = ["avatars", "portfolios", "work_samples"] as const;

/**
 * Deletes the signed-in person's account and everything they made
 * (supabase/account-deletion.sql), then signs them out. Required for the App
 * Store (guideline 5.1.1(v)).
 *
 * Their files go first, with their own session: each bucket lets an owner
 * list and remove what's under their user id, and the database can't reach
 * Storage files when it cascades.
 */
export async function deleteMyAccount(): Promise<{ error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You're signed out. Log in and try again." };

  for (const bucket of BUCKETS) {
    const { data: files } = await supabase.storage
      .from(bucket)
      .list(user.id, { limit: 1000 });
    const paths = (files ?? [])
      .filter((f) => f.id) // folders have no id
      .map((f) => `${user.id}/${f.name}`);
    if (paths.length) await supabase.storage.from(bucket).remove(paths);
  }

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    console.error("[deleteMyAccount]", error.message);
    return {
      error:
        "We couldn't delete your account. Please try again, or contact support.",
    };
  }

  // The user no longer exists; this just clears the sign-in cookies.
  await supabase.auth.signOut().catch(() => {});
  redirect("/account-deleted");
}
