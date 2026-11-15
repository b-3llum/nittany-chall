import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import lines from "./lines.json";
import { Promo, SCENES } from "./Promo";
import { C, FONT, Logo } from "./ui";
import vo from "./vo.json";

/**
 * 9:16 cut for TikTok / Reels / Shorts: the 16:9 promo framed in the middle of a phone screen, the brand on top, and big
 * word-group captions under it (so it works muted). Captions follow the voiceover: each line's words are split into
 * short groups spread over that clip's length.
 */
const TEXT: Record<string, string> = Object.fromEntries((lines as [string, string, string][]).map(([id, , t]) => [id, t]));
const durations = vo as Record<string, number>;

type Cue = { from: number; to: number; text: string; dana?: boolean };
function cues(fps: number): Cue[] {
  const out: Cue[] = [];
  let at = 0;
  const add = (id: string, start: number, dana = false) => {
    const words = TEXT[id].split(/\s+/);
    const groups: string[] = [];
    for (let i = 0; i < words.length; i += 5) groups.push(words.slice(i, i + 5).join(" "));
    // no one- or two-word leftovers on their own
    if (groups.length > 1 && groups.at(-1)!.split(" ").length < 3) groups.splice(-2, 2, `${groups.at(-2)} ${groups.at(-1)}`);
    const len = durations[id] * fps;
    groups.forEach((g, i) => out.push({ from: start + (i / groups.length) * len, to: start + ((i + 1) / groups.length) * len, text: g, dana }));
  };
  for (const s of SCENES) {
    add(s.id, at);
    if (s.id === "persona") add("dana", at + Math.ceil((durations.persona + 0.35) * fps), true);
    at += s.len;
  }
  return out;
}

export function Vertical() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cue = cues(fps).find((c) => frame >= c.from && frame < c.to);
  const scale = 1080 / 1920;
  return (
    <AbsoluteFill style={{ background: C.frame, fontFamily: FONT, color: C.ink }}>
      <div style={{ position: "absolute", top: 150, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <Logo size={96} />
        <div style={{ fontSize: 64, fontWeight: 650, letterSpacing: -2 }}>Gapcheck</div>
        <div style={{ fontSize: 30, color: C.ink2 }}>AI mock interviews for Penn State students</div>
      </div>
      {/* the 1920x1080 promo, scaled to the phone's width */}
      <div style={{ position: "absolute", top: 600, left: 0, width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: "top left", borderRadius: 40, overflow: "hidden", boxShadow: "0 30px 80px rgb(16 18 24 / 0.18)" }}>
        <Promo />
      </div>
      <div style={{ position: "absolute", top: 600 + 1080 * scale + 70, left: 60, right: 60, minHeight: 260, display: "flex", alignItems: "flex-start", justifyContent: "center", textAlign: "center" }}>
        {cue ? (
          <div style={{ fontSize: 58, fontWeight: 650, lineHeight: 1.15, letterSpacing: -1, color: cue.dana ? C.lilac : C.ink }}>{cue.text}</div>
        ) : null}
      </div>
      <div style={{ position: "absolute", bottom: 130, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ background: C.ink, color: C.paper, borderRadius: 999, padding: "20px 40px", fontSize: 38, fontWeight: 600 }}>app.opencoms.org · free</div>
      </div>
    </AbsoluteFill>
  );
}
