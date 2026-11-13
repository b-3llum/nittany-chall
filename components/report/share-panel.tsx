"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { createShare, setShareName, stopShare } from "@/lib/share-actions";
import { plural } from "@/lib/format";

type Share = { url: string; showName: boolean; views: number } | null;

/** Opt-in public result card: create a link, copy/post it, hide the name, or turn it off. */
export function SharePanel({ sessionId, share }: { sessionId: string; share: Share }) {
  const [copied, setCopied] = useState(false);

  if (!share)
    return (
      <div className="flex flex-col gap-3">
        <p className="t-small text-ink-2">Get a link to a card with your readiness score and strongest skills, ready for LinkedIn. Your answers and transcript stay private.</p>
        <form action={createShare.bind(null, sessionId)}>
          <SubmitButton variant="secondary" pendingText="Making your card"><Icon name="share" size={16} />Create share link</SubmitButton>
        </form>
      </div>
    );

  const image = `${new URL(share.url).pathname}/opengraph-image`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the field below is selectable */
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <a href={share.url} target="_blank" rel="noreferrer" className="press block aspect-[1200/630] overflow-hidden rounded-xl border border-rule bg-paper-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated per request, not a static asset */}
        <img src={`${image}?v=${share.showName ? 1 : 0}`} alt="Preview of your result card" width={1200} height={630} className="block size-full object-cover" loading="lazy" decoding="async" />
      </a>

      <div className="flex gap-2">
        <input readOnly value={share.url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-rule bg-paper-2 px-3 py-2 text-[13px]" />
        <button type="button" onClick={copy} className="press hit inline-flex min-h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">
          <span key={copied ? "y" : "n"} className="swap"><Icon name={copied ? "check" : "copy"} size={14} /></span>{copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <a className="press hit inline-flex min-h-10 items-center rounded-full bg-[#0a66c2] px-4 text-[13px] font-medium text-white" target="_blank" rel="noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(share.url)}`}>
          Post on LinkedIn
        </a>
        <a className="press hit inline-flex min-h-10 items-center rounded-full bg-paper-2 px-4 text-[13px] font-medium text-ink-2 hover:text-ink" href={image} download="gapcheck-card.png">
          Download image
        </a>
      </div>

      <form action={setShareName.bind(null, sessionId)} className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 t-small">
          <input type="checkbox" name="showName" defaultChecked={share.showName} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
          Show my name on the card
        </label>
        <noscript><button type="submit" className="t-small link">Save</button></noscript>
      </form>

      <div className="flex items-center justify-between gap-3 border-t border-rule pt-3">
        <span className="t-meta">{share.views ? `Opened ${plural(share.views, "time")}` : "Not opened yet"}</span>
        <form action={stopShare.bind(null, sessionId)}>
          <button type="submit" className="t-small text-bad hover:underline">Stop sharing</button>
        </form>
      </div>
    </div>
  );
}
