import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Account deleted" };

/** Where Profile → Delete account lands after the account is gone. */
export default function AccountDeletedPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Your account has been deleted</h1>
      <p className="mt-4 max-w-md text-lg text-muted-foreground text-balance">
        Your profile and everything you posted are gone. Thanks for being part
        of Action.
      </p>
      <Button asChild variant="outline" className="mt-8 h-11 px-5 text-base">
        <Link href="/">Back to Action</Link>
      </Button>
    </main>
  );
}
