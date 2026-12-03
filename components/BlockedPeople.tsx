import { createClient } from "@/lib/supabase/server";
import { BlockButton } from "@/components/BlockButton";

/**
 * Profile → Blocked: the people you've blocked, each with Unblock
 * (supabase/moderation.sql, my_blocked). Renders nothing when there are none.
 */
export async function BlockedPeople() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_blocked");
  const people = (data ?? []) as { id: string; display_name: string | null }[];
  if (people.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-muted-foreground">Blocked</p>
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="truncate text-sm">{p.display_name || "A member"}</span>
            <BlockButton userId={p.id} name={p.display_name} initialBlocked />
          </li>
        ))}
      </ul>
    </div>
  );
}
