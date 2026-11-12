import { BRAND } from "./brand";

export type EmailContent = {
  /** Shown in the inbox list after the subject. */
  preheader: string;
  heading: string;
  /** Paragraphs before the button. Plain text; escaped. */
  body: string[];
  /** Optional quoted block (e.g. a student's message). Plain text; escaped. */
  quote?: { label: string; text: string };
  cta?: { label: string; url: string };
  /** Small print after the button. */
  footnote?: string[];
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const INK = "#1a1a1a";
const INK2 = "#5f5f5f";
const RULE = "#e3e4e5";
const ACCENT = "#1e407c";
const PAPER2 = "#f5f5f5";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

/** Table-based, inline-styled layout that renders consistently in Gmail, Outlook and Apple Mail. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = (t: string) =>
    `<p style="margin:0 0 16px;font:400 16px/1.55 ${FONT};color:${INK};">${esc(t).replace(/\n/g, "<br>")}</p>`;
  const quote = c.quote
    ? `<p style="margin:8px 0 6px;font:500 13px/1.3 ${FONT};color:${INK2};">${esc(c.quote.label)}</p>
       <div style="margin:0 0 20px;padding:14px 16px;background:${PAPER2};border-radius:10px;font:400 15px/1.55 ${FONT};color:${INK};white-space:pre-line;">${esc(c.quote.text)}</div>`
    : "";
  const cta = c.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:999px;background:${ACCENT};">
         <a href="${esc(c.cta.url)}" style="display:inline-block;padding:13px 26px;font:600 15px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:999px;">${esc(c.cta.label)}</a>
       </td></tr></table>
       <p style="margin:0 0 20px;font:400 13px/1.5 ${FONT};color:${INK2};">Button not working? Paste this link into your browser:<br><a href="${esc(c.cta.url)}" style="color:${ACCENT};word-break:break-all;">${esc(c.cta.url)}</a></p>`
    : "";
  const foot = (c.footnote ?? []).map((t) => `<p style="margin:0 0 8px;font:400 13px/1.5 ${FONT};color:${INK2};">${esc(t)}</p>`).join("");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:${PAPER2};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER2};"><tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:28px;height:28px;background:${ACCENT};border-radius:7px;text-align:center;vertical-align:middle;font:700 16px/28px ${FONT};color:#fff;">G</td>
        <td style="padding-left:10px;font:600 17px/1 ${FONT};color:${INK};letter-spacing:-0.01em;">${esc(BRAND.name)}</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${RULE};border-radius:16px;padding:32px 28px;">
      <h1 style="margin:0 0 16px;font:500 24px/1.25 ${FONT};color:${INK};letter-spacing:-0.015em;">${esc(c.heading)}</h1>
      ${c.body.map(p).join("")}
      ${quote}
      ${cta}
      ${foot ? `<div style="border-top:1px solid ${RULE};padding-top:16px;margin-top:8px;">${foot}</div>` : ""}
    </td></tr>
    <tr><td style="padding:20px 4px 0;font:400 12px/1.5 ${FONT};color:${INK2};">
      ${esc(BRAND.name)} by ${esc(BRAND.team)} · Built for Penn State students in the Nittany AI Challenge.<br>
      AI feedback is practice guidance, not an official evaluation.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const text = [
    c.heading,
    "",
    ...c.body.flatMap((t) => [t, ""]),
    ...(c.quote ? [`${c.quote.label}:`, `"${c.quote.text}"`, ""] : []),
    ...(c.cta ? [`${c.cta.label}: ${c.cta.url}`, ""] : []),
    ...(c.footnote ?? []),
    "",
    `${BRAND.name} by ${BRAND.team}`,
  ].join("\n");

  return { html, text };
}
