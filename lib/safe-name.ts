/**
 * A person's name as it may appear in an email we send to someone else (or to an unverified address).
 * Names are free text, so without this a sign-up name like "URGENT verify at evil.example" becomes the subject of
 * an email from our domain. Anything link-like is dropped, and the name is kept short.
 */
const LINKISH = /(:\/\/|www\.|@|\b[a-z0-9-]+\.(com|org|net|io|co|xyz|app|dev|info|me|ru|cn|tk|link|click|top|site|online|edu|gov|us|example|test)\b)/i;

export function safeName(name: string | null | undefined, fallback = "a Penn State student") {
  const clean = (name ?? "").replace(/[\u0000-\u001f\u007f<>[\]{}|\\]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean || LINKISH.test(clean)) return fallback;
  // at most three words and 40 characters: enough for a real name, too little for a sentence
  return clean.split(" ").slice(0, 3).join(" ").slice(0, 40);
}

export const safeFirstName = (name: string | null | undefined, fallback = "there") => safeName(name, fallback).split(" ")[0] || fallback;
