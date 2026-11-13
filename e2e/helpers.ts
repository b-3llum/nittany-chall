import { readdir, readFile, rm } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";

const MAILBOX = ".mailbox";

export const RUN = Date.now().toString(36);
export const email = (who: string) => `${who}.${RUN}@gapcheck.test`;
export const PASSWORD = `pw-${RUN}-Test!`;

export async function clearMailbox() {
  await rm(MAILBOX, { recursive: true, force: true });
}

/** Newest email to `to` whose subject matches, with the first link in it. */
export async function latestEmail(to: string, subject: RegExp) {
  for (let i = 0; i < 40; i++) {
    const files = (await readdir(MAILBOX).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse();
    for (const f of files) {
      const mail = JSON.parse(await readFile(`${MAILBOX}/${f}`, "utf8")) as { to: string; subject: string; text: string };
      if (mail.to === to && subject.test(mail.subject)) return { ...mail, link: /(https?:\/\/\S+)/.exec(mail.text)?.[1] ?? "" };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email to ${to} matching ${subject}`);
}

export async function confirmEmail(page: Page, to: string) {
  const mail = await latestEmail(to, /confirm your email/i);
  expect(mail.link).toContain("/api/auth/verify-email");
  await page.goto(mail.link);
}

export async function choose(page: Page, name: RegExp) {
  await page.getByRole("radio", { name }).click();
}

/** Answers the text interview until it ends, then opens the report. */
/** Answers until the interview ends (v3 adds a warm-up, a background question and a wrap-up around the technical ones). */
export async function doInterview(page: Page, answers: string[]) {
  await page.getByRole("button", { name: /I'm ready|Resume interview/ }).click();
  const ended = page.getByText("That's the interview.");
  const box = page.getByLabel("Your answer");
  for (let i = 0; i < 14; i++) {
    await expect(box.or(ended)).toBeVisible();
    if (await ended.isVisible()) break;
    const a = answers[i] ?? `Another answer, number ${i + 1}.`;
    await box.fill(a);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(a).first()).toBeVisible();
  }
  await expect(ended).toBeVisible();
  await page.getByRole("button", { name: "See my results" }).click();
  await expect(page.getByRole("heading", { name: /Your #1 gap/ })).toBeVisible();
}
export async function signUpViaForm(page: Page, name: string, to: string, cta: RegExp) {
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Email").fill(to);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: cta }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();
}
