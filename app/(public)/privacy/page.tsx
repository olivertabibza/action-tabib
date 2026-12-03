import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy" };

// Plain-language draft. Keep it in step with what the app actually collects;
// a lawyer should review it before launch (App Store guideline 5.1.1(i)).
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Action is run by {LEGAL.company} (&ldquo;we&rdquo;). This policy
        explains what we collect when you use Action on the web or in our
        app, how we use it, who can see it, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your email address and password
          (stored only in encrypted, hashed form), and whether you joined as a
          professional or a fan.
        </li>
        <li>
          <strong>Your profile:</strong> name, role, headline, bio, photo,
          portfolio files, work samples, links and anything else you add.
        </li>
        <li>
          <strong>What you do on Action:</strong> posts, comments, reactions,
          follows, connections, saved items, projects and roles you post,
          applications you send, classes, events and articles you post or join,
          reviews, and messages you send.
        </li>
        <li>
          <strong>Invites:</strong> who invited you, the invites you send, and
          when an invite link was opened or used.
        </li>
        <li>
          <strong>Device and usage basics:</strong> cookies that keep you
          signed in and remember your theme and time zone, and the standard
          logs our hosting providers keep (such as IP address and browser
          type).
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run Action: show your profile and content, deliver messages, and process applications and enrollments.</li>
        <li>To review professional applications and keep the community safe, including handling reports.</li>
        <li>To send account emails, such as password resets and decisions on your application.</li>
        <li>To fix problems and improve Action.</li>
      </ul>
      <p>We don&rsquo;t sell your personal information, and we don&rsquo;t show third-party ads.</p>

      <h2>Who can see what</h2>
      <ul>
        <li>An approved professional&rsquo;s profile and posts can be seen by Action members and fans.</li>
        <li>Applications under review are seen only by you and our admins.</li>
        <li>Messages are seen only by the people in the conversation. Admins may review content that&rsquo;s reported to them.</li>
        <li>The person who invited you sees your name and whether you joined.</li>
      </ul>

      <h2>Service providers</h2>
      <p>
        We use trusted providers to run Action: Supabase (database, sign-in
        and file storage), Vercel (hosting), and Resend (email). If we add
        text messages, we&rsquo;ll use an SMS provider such as Twilio. They
        process your information only to provide their service to us.
      </p>

      <h2>Keeping and deleting your information</h2>
      <p>
        We keep your information while your account is open. You can delete
        your account at any time in <strong>Profile → Delete account</strong>.
        That permanently deletes your profile, files and everything you posted
        or sent. Backups are cleared on our providers&rsquo; normal schedule.
      </p>

      <h2>Your choices and rights</h2>
      <p>
        You can see and edit your information in your profile, and ask us for
        a copy, a correction or deletion by emailing{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. Depending on where
        you live, you may have other rights under local law, and we&rsquo;ll
        honor them.
      </p>

      <h2>Age</h2>
      <p>
        Action is for people {LEGAL.minAge} and older. We don&rsquo;t knowingly
        collect information from anyone younger. If you believe a child has
        signed up, contact us and we&rsquo;ll delete the account.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy in a meaningful way, we&rsquo;ll tell you in
        the app or by email before the change takes effect.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about privacy: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
        See also our <Link href="/terms">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}
