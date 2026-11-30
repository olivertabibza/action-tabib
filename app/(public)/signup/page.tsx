import type { Metadata } from "next";
import { isInviteCode } from "@/lib/invites";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; invite?: string }>;
}) {
  const { type, invite } = await searchParams;
  return (
    <SignupForm
      type={type === "fan" || type === "creator" ? type : null}
      inviteCode={isInviteCode(invite) ? invite : null}
    />
  );
}
