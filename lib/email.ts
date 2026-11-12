import "server-only";
import { Resend } from "resend";
import { renderEmail, type EmailContent } from "./email-template";

// .trim(): env files edited on Windows can carry a stray \r that makes the sender invalid.
const FROM = (process.env.EMAIL_FROM ?? "Gapcheck <hello@opencoms.org>").trim();

type Mail = { to: string; subject: string } & EmailContent;

/** Sends a branded email via Resend. Without RESEND_API_KEY (local dev) it logs it, and drops it in MAILBOX_DIR. */
export async function sendEmail({ to, subject, ...content }: Mail) {
  const { html, text } = renderEmail(content);
  if (!process.env.RESEND_API_KEY) {
    console.info(`\n[email:dev] to=${to}\nsubject=${subject}\n${text}\n`);
    // Dev/test only: drop emails in a folder so end-to-end tests can open confirmation links.
    if (process.env.MAILBOX_DIR && process.env.NODE_ENV !== "production") {
      const { mkdir, writeFile } = await import("node:fs/promises");
      await mkdir(process.env.MAILBOX_DIR, { recursive: true });
      const base = `${process.env.MAILBOX_DIR}/${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, "_")}`;
      await writeFile(`${base}.json`, JSON.stringify({ to, subject, text }));
      await writeFile(`${base}.html`, html);
    }
    return;
  }
  const resend = new Resend(process.env.RESEND_API_KEY.trim());
  const { error } = await resend.emails.send({ from: FROM, to, subject, text, html });
  if (error) throw new Error(`Email failed: ${error.message}`);
}
