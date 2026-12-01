import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Use" };

// Plain-language draft, including the zero-tolerance community rules Apple
// expects from apps with user-generated content (guideline 1.2). A lawyer
// should review it before launch.
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms are an agreement between you and {LEGAL.company} about
        using Action. By creating an account or using Action, you agree to
        them and to our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Who can use Action</h2>
      <p>
        You must be at least {LEGAL.minAge} and able to agree to these terms.
        Fans can sign up freely. Industry professionals join by invite or from
        the waitlist, and we review every professional profile before it goes
        live. We may decline or remove any application.
      </p>

      <h2>Your account</h2>
      <p>
        Give accurate information, keep your password private, and tell us if
        someone else gets into your account. You&rsquo;re responsible for what
        happens under your account.
      </p>

      <h2>Community rules: zero tolerance</h2>
      <p>Action is a professional community. You may not post, send or upload anything that:</p>
      <ul>
        <li>harasses, bullies, threatens or demeans anyone, or is hateful or discriminatory;</li>
        <li>is sexually explicit, or sexualizes anyone, especially minors;</li>
        <li>is violent, illegal, or promotes harm;</li>
        <li>is spam, a scam, misleading, or impersonates someone;</li>
        <li>shares someone else&rsquo;s private information or work without permission;</li>
        <li>offers casting, work or classes that are fake or exploitative.</li>
      </ul>
      <p>
        We have zero tolerance for objectionable content and abusive users.
        You can report content and block other members. We review reports
        promptly, remove content that breaks these rules, and may suspend or
        delete the accounts responsible.
      </p>

      <h2>Your content</h2>
      <p>
        You own what you post. You give us permission to host, display and
        share it on Action so the service works, for example showing your
        profile to members. That permission ends when you delete the content
        or your account, except where others have already shared it or we must
        keep it by law.
      </p>

      <h2>Projects, classes and events</h2>
      <p>
        Members arrange projects, roles, classes and events with each other.
        We don&rsquo;t employ anyone through Action and aren&rsquo;t a party to
        those arrangements. Use good judgment, and report anything that looks
        wrong.
      </p>

      <h2>Ending your account</h2>
      <p>
        You can delete your account at any time in Profile → Delete account.
        We may suspend or close accounts that break these terms.
      </p>

      <h2>Disclaimers and liability</h2>
      <p>
        Action is provided &ldquo;as is&rdquo;. To the extent the law allows,
        we aren&rsquo;t liable for indirect or consequential losses, or for
        what members post or do. Nothing here limits rights you have by law.
      </p>

      <h2>Changes and law</h2>
      <p>
        We may update these terms and will tell you before meaningful changes
        take effect. These terms are governed by the laws of {LEGAL.state},
        USA.
      </p>

      <h2>Contact</h2>
      <p>
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
      </p>
    </LegalPage>
  );
}
