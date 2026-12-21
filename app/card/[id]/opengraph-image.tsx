import { ImageResponse } from "next/og";
import { readinessBand } from "@/lib/format";
import { BRAND } from "@/lib/brand";
import { loadCard } from "@/lib/share";

export const alt = "Interview readiness card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const C = {
  ink: "#15171c",
  ink2: "#646a78",
  ink3: "#9aa0ac",
  paper2: "#f5f6f8",
  rule: "#e7e9ed",
  mint: "#1d7a4b",
  mintSoft: "#e3f6eb",
  sky: "#24679f",
  rose: "#b03a48",
  lilac: "#6a4fd0",
  lilacSoft: "#efeafe",
  peachSoft: "#fdf0df",
  peach: "#9a5b0c",
};

function Logo() {
  return (
    <div style={{ display: "flex", width: 44, height: 44, borderRadius: 12, background: C.ink, alignItems: "center", justifyContent: "center" }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
        <path d="M5 9v6M9.5 6v12M14.5 9v6M19 11v2" />
      </svg>
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await loadCard(id);

  if (!card)
    return new ImageResponse(
      (
        <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", gap: 20, background: C.lilacSoft, fontSize: 48, fontWeight: 600, color: C.ink }}>
          <Logo />
          {BRAND.name}
        </div>
      ),
      size,
    );

  const tone = card.readiness >= 7 ? C.mint : card.readiness >= 5 ? C.sky : C.rose;
  const r = 92;
  const circ = 2 * Math.PI * r;
  const dash = (Math.max(0, Math.min(10, card.readiness)) / 10) * circ;
  const date = card.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 36, background: `linear-gradient(135deg, ${C.lilacSoft} 0%, #e5f1fc 100%)`, color: C.ink, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, background: "#fff", borderRadius: 32, padding: "36px 48px", boxShadow: "0 10px 40px rgba(21,23,28,0.08)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Logo />
              <span style={{ fontSize: 28, fontWeight: 600 }}>{BRAND.name}</span>
            </div>
            <span style={{ fontSize: 22, color: C.ink2 }}>{`${card.mode === "mini" ? "Mini" : "Full"} mock interview · ${date}`}</span>
          </div>

          <div style={{ display: "flex", flex: 1, gap: 48, marginTop: 28, alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", width: 400 }}>
              <span style={{ fontSize: card.name && card.name.length > 20 ? 40 : 50, fontWeight: 700, lineHeight: 1.1 }}>{card.name ?? "A Penn State student"}</span>
              <span style={{ fontSize: 26, color: C.ink2, marginTop: 10 }}>{card.role}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 30 }}>
                <div style={{ display: "flex", position: "relative", width: 210, height: 210, alignItems: "center", justifyContent: "center" }}>
                  <svg width="210" height="210" viewBox="0 0 210 210" style={{ position: "absolute", top: 0, left: 0 }}>
                    <circle cx="105" cy="105" r={r} fill="none" stroke={C.paper2} strokeWidth="18" />
                    <circle cx="105" cy="105" r={r} fill="none" stroke={tone} strokeWidth="18" strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} transform="rotate(-90 105 105)" />
                  </svg>
                  {card.mode === "mini" ? (
                    <span style={{ display: "flex", fontSize: 30, fontWeight: 700, textAlign: "center", padding: "0 30px" }}>{readinessBand(card.readiness)}</span>
                  ) : (
                    <div style={{ display: "flex", alignItems: "baseline" }}>
                      <span style={{ fontSize: 76, fontWeight: 700 }}>{card.readiness}</span>
                      <span style={{ fontSize: 30, color: C.ink3 }}>/10</span>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <span style={{ fontSize: 22, color: C.ink2 }}>{card.mode === "mini" ? "Early read" : "Interview readiness"}</span>
                  {card.growth != null && card.growth !== 0 ? (
                    <span style={{ display: "flex", fontSize: 22, fontWeight: 600, color: card.growth > 0 ? C.mint : C.ink2, background: card.growth > 0 ? C.mintSoft : C.paper2, borderRadius: 999, padding: "6px 14px" }}>
                      {`${card.growth > 0 ? "+" : ""}${card.growth} since first try`}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
              {card.top.length ? <span style={{ fontSize: 20, fontWeight: 600, color: C.ink3, letterSpacing: 2 }}>STRONGEST SKILLS</span> : null}
              {card.top.map((t) => (
                <div key={t.name} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}>
                    <span style={{ fontWeight: 500 }}>{t.name}</span>
                    <span style={{ color: C.ink2 }}>{`${t.score}/5`}</span>
                  </div>
                  <div style={{ display: "flex", height: 12, borderRadius: 999, background: C.paper2 }}>
                    <div style={{ display: "flex", width: `${(t.score / 5) * 100}%`, height: 12, borderRadius: 999, background: C.lilac }} />
                  </div>
                </div>
              ))}
              {card.strengths.length && card.top.length < 3 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: card.top.length ? 6 : 0 }}>
                  <span style={{ fontSize: 20, fontWeight: 600, color: C.ink3, letterSpacing: 2 }}>STRENGTHS</span>
                  {card.strengths.slice(0, 3 - card.top.length).map((s) => (
                    <div key={s} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24 }}>
                      <div style={{ display: "flex", width: 28, height: 28, borderRadius: 999, background: C.mintSoft, color: C.mint, alignItems: "center", justifyContent: "center" }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.mint} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                      </div>
                      <span>{s}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {card.practicing ? (
                <div style={{ display: "flex", marginTop: 8, fontSize: 22, color: C.peach, background: C.peachSoft, borderRadius: 16, padding: "12px 18px" }}>
                  {`Now practicing: ${card.practicing}`}
                </div>
              ) : null}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${C.rule}`, paddingTop: 18, fontSize: 18, color: C.ink3 }}>
            <span>AI mock technical interview, scored on real interview skills</span>
            <span>{new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").host}</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
