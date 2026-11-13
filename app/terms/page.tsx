import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal-page";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <LegalPage
      title="Terms of use"
      updated="November 12, 2026"
      intro={
        <p>
          By using {BRAND.name} you agree to these terms. They are short on purpose. {BRAND.name} is a free student prototype by {BRAND.team}, not an official
          Penn State service.
        </p>
      }
    >
      <Section title="What this is">
        <p>
          {BRAND.name} gives AI-generated practice feedback. Scores, reports and model answers are <strong>practice guidance, not an official evaluation</strong>,
          and they can be wrong. Don&apos;t rely on them for academic, hiring or other important decisions.
        </p>
        <p>It&apos;s a prototype: features may change, and the service may be unavailable or shut down.</p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>Use your real name and an email you control. Keep your password private.</li>
          <li>Don&apos;t share personal, confidential or employer information in your answers.</li>
          <li>Don&apos;t try to break, overload or misuse the service, or use it to generate content unrelated to interview practice.</li>
        </ul>
      </Section>

      <Section title="Mentors and students">
        <ul>
          <li>Mentors volunteer their time. Every mentor is reviewed before students can find them, but we can&apos;t guarantee advice or availability.</li>
          <li>Be respectful. No harassment, discrimination, spam, recruiting pitches or requests for payment.</li>
          <li>Meet only in professional settings, and report anything that feels wrong with the Report button. We review reports within 24 hours and may suspend accounts.</li>
        </ul>
      </Section>

      <Section title="Your content">
        <p>
          Your answers and messages stay yours. You let us store and process them to run the service, as described in the <Link href="/privacy" className="link">privacy page</Link>.
          You can delete them at any time from Settings.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions: <span className="select-all font-medium text-ink">{BRAND.contact}</span>
        </p>
      </Section>
    </LegalPage>
  );
}
