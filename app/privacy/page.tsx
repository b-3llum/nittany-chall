import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/legal-page";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      updated="November 12, 2026"
      intro={
        <p>
          {BRAND.name} is a student project by {BRAND.team} for the Nittany AI Challenge. It is not an official Penn State service. This page explains, in plain
          language, what we collect, why, who processes it, and how to delete it.
        </p>
      }
    >
      <Section title="What we collect">
        <ul>
          <li><strong>Account details:</strong> your first name, email and a securely hashed password.</li>
          <li><strong>Onboarding answers:</strong> your track, year, goal, interview timeline and practice pledge.</li>
          <li><strong>Interview transcripts:</strong> the text of the interviewer&apos;s questions and your answers, how long you spoke, and the report generated from them.</li>
          <li><strong>Practice:</strong> your exercise answers, scores and your weekly plan.</li>
          <li><strong>Your resume, if you add one:</strong> its text, our review of it and the interview questions we wrote about it. We don&apos;t keep the file you upload.</li>
          <li><strong>Job postings you add:</strong> the posting text and link, our analysis of it, and a prep brief researched from public web pages about the company.</li>
          <li><strong>What interviews learn about you:</strong> a short summary of what you share in the warm-up (studies, projects, interests), so later interviews can ask about your own work. You can clear it on your Profile page.</li>
          <li><strong>Mentor features:</strong> mentor profiles, connection requests and messages between a student and a mentor.</li>
          <li><strong>Feedback</strong> you send us, and basic usage events (for example &ldquo;started an interview&rdquo;) so we can see which steps work.</li>
          <li><strong>A cookie</strong> with a random id, so you can try an interview before creating an account, and a cookie for your theme choice.</li>
          <li><strong>Page visits</strong>: which pages you open and when, the site that sent you, your device type, browser and system, your country when available, and a <em>shortened</em> IP address (the last part removed, so it can&apos;t identify you). Visits are grouped under a random label derived from the cookie above, so we can see how people move through the app and fix the steps where they get stuck. We keep them for 90 days. If your browser sends Global Privacy Control or Do Not Track, we only count the page view, with no label and no IP.</li>
        </ul>
      </Section>

      <Section title="Voice">
        <p>
          When you answer out loud, your audio is sent to our speech-to-text provider to be turned into text. <strong>We do not store your audio</strong>: only the
          resulting text is saved. You can type every answer instead.
        </p>
      </Section>

      <Section title="Who processes your data">
        <ul>
          <li><strong>Google (Gemini API):</strong> runs the AI interviewer, the report, the grading, the resume review and the company research (using Google Search). It receives your answers as text, and your resume or job postings if you add them. Company research searches for the company and role, never for you.</li>
          <li><strong>ElevenLabs:</strong> turns your spoken answers into text and reads the interviewer&apos;s questions aloud.</li>
          <li><strong>Resend:</strong> sends account and notification emails.</li>
          <li><strong>DigitalOcean</strong> hosts the app and its database in the United States; <strong>Cloudflare</strong> provides DNS.</li>
        </ul>
        <p>We don&apos;t sell your data, show ads, or share it with employers.</p>
      </Section>

      <Section title="Who can see what">
        <ul>
          <li>Your interviews, scores and reports are visible to you, and to the {BRAND.team} admins as described below. No one else sees them.</li>
          <li>If you create a share link for a result, anyone with that link sees a card with your readiness score, strongest skills and (if you choose) your name. Never your answers or transcript. &ldquo;Stop sharing&rdquo; turns the link off right away.</li>
          <li>A mentor sees your name, the skill you&apos;re working on and your message when you send a request. Your email is shared only if they accept.</li>
          <li>Faculty see only anonymous totals (for example &ldquo;12 students struggle with log analysis&rdquo;), and only if you turn on sharing in Settings.</li>
          <li>The {BRAND.team} admins can see account data to approve mentors and handle reports. To improve the questions, grading and app, they can also read interview transcripts and reports, in a read-only view: they can&apos;t change them, and every time an admin opens one, it&apos;s logged.</li>
        </ul>
      </Section>

      <Section title="Keeping and deleting your data">
        <p>
          You can delete your account and everything tied to it at any time from <Link href="/settings" className="link">Settings</Link>. Deletion is
          immediate and permanent. Nightly backups are kept for up to 14 days and then overwritten.
        </p>
        <p>This project runs for the 2026 Nittany AI Challenge. If it is shut down, all data will be deleted.</p>
      </Section>

      <Section title="Contact">
        <p>
          Questions or requests: <span className="select-all font-medium text-ink">{BRAND.contact}</span>
        </p>
      </Section>
    </LegalPage>
  );
}
