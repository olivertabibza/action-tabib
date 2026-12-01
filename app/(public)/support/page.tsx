import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Support" };

// The support URL for the App Store listing and the in-app contact point
// Apple requires (guidelines 1.2 and 2.1).
export default function SupportPage() {
  return (
    <LegalPage title="Support" updated={false}>
      <p>
        Need help, want to report something, or have a question? Email us at{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. A person reads
        every message, usually within one business day.
      </p>

      <h2>Report a person or content</h2>
      <p>
        Email us the link to the profile, post or message and tell us what
        happened. We review reports promptly and remove anything that breaks
        our <Link href="/terms">community rules</Link>.
      </p>

      <h2>Account help</h2>
      <ul>
        <li>
          <strong>Forgot your password?</strong> Use{" "}
          <Link href="/forgot-password">Reset password</Link> on the log-in
          screen.
        </li>
        <li>
          <strong>Joining as a professional:</strong> open the invite link a
          member sent you. Without one, you can apply and join the waitlist.
        </li>
        <li>
          <strong>Get the app:</strong> see{" "}
          <Link href="/install">how to install Action</Link> on your phone.
        </li>
        <li>
          <strong>Delete your account:</strong> Profile → Delete account. It
          permanently removes your profile and everything you posted.
        </li>
      </ul>

      <h2>Privacy</h2>
      <p>
        Read our <Link href="/privacy">Privacy Policy</Link>, or email us to
        ask for a copy or deletion of your information.
      </p>
    </LegalPage>
  );
}
