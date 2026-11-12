import "server-only";
import { Resend } from "resend";

// .trim(): env files edited on Windows can carry a stray \r that makes the sender invalid.
const FROM = (process.env.EMAIL_FROM ?? "Gapcheck <hello@opencoms.org>").trim();

type Mail = { to: string; subject: string; text: string; html?: string };

/** Sends via Resend. Without RESEND_API_KEY (local dev) it logs the email instead. */
export async function sendEmail({ to, subject, text, html }: Mail) {
  if (!process.env.RESEND_API_KEY) {
    console.info(`\n[email:dev] to=${to}\nsubject=${subject}\n${text}\n`);
    return;
  }
  const resend = new Resend(process.env.RESEND_API_KEY.trim());
  const { error } = await resend.emails.send({ from: FROM, to, subject, text, html: html ?? textToHtml(text) });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

function textToHtml(text: string) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linked = esc.replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>');
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a">${linked.replace(/\n/g, "<br>")}</div>`;
}
