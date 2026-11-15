import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import vo from "./vo.json";
import { Avatar, Bar, Bubble, C, Card, Check, FONT, Kicker, Logo, Pill, Pop, Ring, Rise, Type, lerp, useIn, useOut } from "./ui";

const FPS = 30;
const f = (sec: number) => Math.ceil(sec * FPS);

/* Scene lengths follow the voiceover (+ a little air). */
export const SCENES = [
  { id: "hook", len: f(vo.hook + 1.0) },
  { id: "title", len: f(vo.title + 0.9) },
  { id: "persona", len: f(vo.persona + 0.35 + vo.dana + 0.8) },
  { id: "adapt", len: f(vo.adapt + 1.0) },
  { id: "report", len: f(vo.report + 1.0) },
  { id: "job", len: f(vo.job + 1.0) },
  { id: "prove", len: f(vo.prove + 0.9) },
  { id: "numbers", len: f(vo.numbers + 0.8) },
  { id: "close", len: f(vo.close + 2.2) },
] as const;
export const TOTAL = SCENES.reduce((s, x) => s + x.len, 0);

/* ── background: soft pastel light drifting slowly ── */
function Backdrop() {
  const t = useCurrentFrame() / FPS;
  const blob = (x: number, y: number, r: number, color: string, dx: number, dy: number) => (
    <div style={{ position: "absolute", left: x + Math.sin(t * 0.25 + dx) * 60, top: y + Math.cos(t * 0.2 + dy) * 50, width: r, height: r, borderRadius: 999, background: color, filter: "blur(120px)", opacity: 0.9 }} />
  );
  return (
    <AbsoluteFill style={{ background: C.frame, overflow: "hidden" }}>
      {blob(-200, -250, 900, C.lilacSoft, 0, 1)}
      {blob(1200, 450, 900, C.skySoft, 2, 3)}
      {blob(500, 700, 700, C.mintSoft, 4, 5)}
    </AbsoluteFill>
  );
}

/** Wraps a scene: everything eases out during the last frames, so cuts feel like transitions. */
function Scene({ len, children }: { len: number; children: React.ReactNode }) {
  const out = useOut(len, 10);
  return <AbsoluteFill style={{ opacity: 1 - out, transform: `translateY(${-out * 24}px) scale(${1 - out * 0.02})`, fontFamily: FONT, color: C.ink }}>{children}</AbsoluteFill>;
}

/* ── 1. hook ── */
function Hook({ len }: { len: number }) {
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "150px 180px", display: "flex", flexDirection: "column", gap: 18 }}>
        <Rise delay={0}><div style={{ fontSize: 96, fontWeight: 650, letterSpacing: -3 }}>You studied.</div></Rise>
        <Rise delay={22}><div style={{ fontSize: 96, fontWeight: 650, letterSpacing: -3 }}>You practiced.</div></Rise>
        <Rise delay={48}><div style={{ fontSize: 56, fontWeight: 450, color: C.ink2, letterSpacing: -1.5 }}>Then the interviewer asked…</div></Rise>
        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 22, width: 1100 }}>
          <Bubble delay={70} width={1000}>
            <Type text="You see 300 failed logons, then one success from the same IP. Which events are those, and what do you do next?" delay={74} cps={60} />
          </Bubble>
          <Bubble me delay={128}>
            <span>Um</span>
            <Dots delay={135} />
          </Bubble>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}
function Dots({ delay }: { delay: number }) {
  const fr = useCurrentFrame() - delay;
  if (fr < 0) return null;
  return (
    <span style={{ display: "inline-flex", gap: 6, marginLeft: 10, verticalAlign: "middle" }}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ width: 9, height: 9, borderRadius: 9, background: "currentColor", opacity: 0.35 + 0.6 * Math.max(0, Math.sin((fr - i * 5) / 5)) }} />
      ))}
    </span>
  );
}

/* ── 2. title ── */
function Title({ len }: { len: number }) {
  const g = useIn(0, { damping: 14, stiffness: 90 });
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 36 }}>
        <div style={{ transform: `scale(${lerp(g, 0.7, 1)})`, opacity: g }}><Logo size={170} grow={g} /></div>
        <Rise delay={8}><div style={{ fontSize: 120, fontWeight: 650, letterSpacing: -4 }}>Gapcheck</div></Rise>
        <Rise delay={20}><div style={{ fontSize: 44, color: C.ink2, letterSpacing: -1 }}>Find your technical gap before the interviewer does.</div></Rise>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 3. persona ── */
const INTERVIEWERS: [string, string, string, string][] = [
  ["Dana Okafor", "SOC Analyst", C.lilacSoft, C.lilac],
  ["Sam Ortiz", "Penetration Tester", C.roseSoft, C.rose],
  ["Marcus Bell", "Security Engineer", C.skySoft, C.sky],
  ["Priya Raman", "Software Engineer", C.mintSoft, C.mint],
  ["Ravi Desai", "ML Engineer", C.peachSoft, C.peach],
  ["Jess Nakamura", "Cloud / DevOps", C.lilacSoft, C.lilac],
  ["Elena Vasquez", "Data Analyst", C.roseSoft, C.rose],
  ["Carmen Ruiz", "IT Support", C.skySoft, C.sky],
  ["Olivia Grant", "Financial Analyst", C.mintSoft, C.mint],
  ["Derek Okonkwo", "Supply Chain", C.peachSoft, C.peach],
];
function Persona({ len }: { len: number }) {
  const fr = useCurrentFrame();
  const danaAt = f(vo.persona + 0.35);
  const speaking = fr > danaAt && fr < danaAt + f(vo.dana);
  const pills = ["incident triage", "Windows event logs", "phishing analysis", "detection rules"];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "120px 140px", display: "grid", gridTemplateColumns: "640px 1fr", gap: 70, alignItems: "center" }}>
        <Rise delay={0}>
          <Card style={{ padding: 44 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
              <div style={{ position: "relative" }}>
                {speaking
                  ? [0, 1].map((i) => {
                      const k = ((fr - danaAt + i * 18) % 36) / 36;
                      return <div key={i} style={{ position: "absolute", inset: 0, borderRadius: 999, border: `3px solid ${C.lilac}`, transform: `scale(${1 + k * 0.5})`, opacity: 0.5 * (1 - k) }} />;
                    })
                  : null}
                <Avatar name="Dana" size={120} />
              </div>
              <div>
                <div style={{ fontSize: 44, fontWeight: 650, letterSpacing: -1 }}>Dana Okafor</div>
                <div style={{ fontSize: 28, color: C.ink2 }}>SOC Lead · 9 years</div>
              </div>
            </div>
            <div style={{ fontSize: 26, lineHeight: 1.5, color: C.ink2, marginTop: 26 }}>
              Started on a university help desk, now leads a 12-person security operations team watching hospital and university networks.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
              {pills.map((p, i) => (
                <Pop key={p} delay={30 + i * 6}><Pill>{p}</Pill></Pop>
              ))}
            </div>
          </Card>
        </Rise>
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <Rise delay={10}><Kicker>Ten tracks · ten interviewers</Kicker></Rise>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {INTERVIEWERS.map(([n, role, bg, fg], i) => (
              <Pop key={n} delay={18 + i * 7}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, background: i === 0 ? C.paper : C.paper2, border: i === 0 ? `2px solid ${C.lilac}` : "2px solid transparent", borderRadius: 16, padding: "8px 14px" }}>
                  <Avatar name={n} size={40} bg={bg} fg={fg} />
                  <div><div style={{ fontSize: 20, fontWeight: 600 }}>{n}</div><div style={{ fontSize: 16, color: C.ink2 }}>{role}</div></div>
                </div>
              </Pop>
            ))}
          </div>
          <Pop delay={f(10.2)} style={{ alignSelf: "flex-start" }}><Pill bg={C.mintSoft} fg={C.mint} size={22}><Check on size={22} />Internship mode: the basics, in plain English</Pill></Pop>
          <Rise delay={f(13.0)}><div style={{ fontSize: 60, fontWeight: 650, letterSpacing: -2.5, lineHeight: 1.05 }}>A conversation, not a quiz.</div></Rise>
          <div style={{ marginTop: 4 }}>
            <Bubble delay={danaAt - 6} width={900} tag={<Pill bg={C.lilacSoft} fg={C.lilac} size={20}>Getting to know you · not scored</Pill>}>
              <Type text="Hi Jordan, I'm Dana. I lead a security operations team. Tell me a bit about yourself." delay={danaAt} cps={19} />
            </Bubble>
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 4. adapts + hints ── */
function Adapt({ len }: { len: number }) {
  const fr = useCurrentFrame();
  const level = interpolate(fr, [60, 150], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const steps = ["Basic", "Core", "Stretch"];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "110px 140px", display: "grid", gridTemplateColumns: "520px 1fr", gap: 80, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
          <Rise><Kicker color={C.sky}>Adapts to you</Kicker></Rise>
          <Rise delay={6}><div style={{ fontSize: 72, fontWeight: 650, letterSpacing: -2.5, lineHeight: 1.05 }}>Starts easy.<br />Meets you<br />where you are.</div></Rise>
          <Rise delay={14}>
            <Card style={{ padding: 28 }}>
              <div style={{ fontSize: 22, color: C.ink2, marginBottom: 16 }}>Difficulty</div>
              <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {steps.map((s, i) => (
                  <div key={s} style={{ height: 64, borderRadius: 16, background: C.paper2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 600, color: C.ink2 }}>{s}</div>
                ))}
                <div style={{ position: "absolute", top: 0, left: `calc(${level} * (100% + 10px) / 3)`, width: "calc((100% - 20px) / 3)", height: 64, borderRadius: 16, background: C.ink, color: C.paper, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 600 }}>
                  {level < 0.5 ? "Basic" : "Core"}
                </div>
              </div>
            </Card>
          </Rise>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Bubble delay={4} width={920} tag={<Pill size={18}>Question 1 of 4 · basic</Pill>}>What's the difference between an event, an alert and an incident?</Bubble>
          <Bubble me delay={34} width={760}>An alert is something a tool flags… I'm honestly not sure about incident.</Bubble>
          <Bubble delay={70} width={920} tag={<Pill bg={C.lemonSoft} fg={C.lemon} size={18}>Hint</Pill>}>Think about it this way: which of those would you wake someone up for?</Bubble>
          <Bubble me delay={112} width={760}>Oh! A confirmed threat that needs a response. That's the incident.</Bubble>
          <Pop delay={140} style={{ alignSelf: "flex-start" }}><Pill bg={C.mintSoft} fg={C.mint} size={24}><Check on size={26} />A nudge, not a dead end</Pill></Pop>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 5. report ── */
function Report({ len }: { len: number }) {
  const skills: [string, number, string][] = [
    ["Phishing analysis", 4, C.mint],
    ["Incident response", 4, C.mint],
    ["Windows log analysis", 3, C.sky],
    ["SIEM detection", 2, C.rose],
  ];
  const points: [string, boolean][] = [
    ["Check the logon event IDs (4625, 4624)", true],
    ["Scope what the account did next", true],
    ["Contain: disable the account, block the IP", false],
  ];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "100px 120px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40, alignContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <Rise><Card style={{ display: "flex", gap: 36, alignItems: "center" }}>
            <Ring value={7} max={10} size={210} stroke={20} color={C.mint} delay={6} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 24, color: C.ink2 }}>Interview readiness</div>
              <div style={{ fontSize: 30, lineHeight: 1.4, marginTop: 10 }}>
                <b>Why 7/10:</b> strong on phishing and incident response; the SIEM question pulled it down.
              </div>
            </div>
          </Card></Rise>
          <Rise delay={14}><Card>
            <div style={{ fontSize: 30, fontWeight: 650, marginBottom: 22 }}>By skill</div>
            {skills.map(([name, v, color], i) => (
              <div key={name} style={{ marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, marginBottom: 8 }}><span>{name}</span><span style={{ color: C.ink2 }}>{v}/5</span></div>
                <Bar value={v} max={5} color={color} delay={22 + i * 7} width={760} />
              </div>
            ))}
          </Card></Rise>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <Rise delay={30}><Card>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}><Pill bg={C.lemonSoft} fg={C.lemon}>Partial</Pill><span style={{ fontSize: 22, color: C.ink2 }}>Question 2 · 1 hint</span></div>
            <div style={{ fontSize: 28, fontWeight: 600, marginBottom: 18 }}>A strong answer covers</div>
            {points.map(([p, on], i) => (
              <Rise key={p} delay={44 + i * 10} y={10}><div style={{ display: "flex", gap: 14, alignItems: "center", fontSize: 25, marginBottom: 14, color: on ? C.ink : C.ink2 }}><Check on={on} />{p}</div></Rise>
            ))}
          </Card></Rise>
          <Rise delay={70}><Card>
            <div style={{ fontSize: 28, fontWeight: 600, marginBottom: 18 }}>What to look into next</div>
            {["SIEM correlation rules", "Account containment steps", "Windows logon types (2, 3, 10)"].map((s, i) => (
              <Pop key={s} delay={84 + i * 9} style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 14 }}>
                <span style={{ width: 36, height: 36, borderRadius: 999, background: C.skySoft, color: C.sky, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 650, fontSize: 20 }}>{i + 1}</span>
                <span style={{ fontSize: 25 }}>{s}</span>
              </Pop>
            ))}
          </Card></Rise>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 6. practice for a real job posting ── */
function Job({ len }: { len: number }) {
  const askAt = f(3.3);
  const gapAt = f(6.6);
  const needs = ["Ghidra or IDA Pro", "x86 / ARM assembly", "C and Python", "Malware analysis"];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "100px 120px", display: "grid", gridTemplateColumns: "0.9fr 1.1fr", gap: 44, alignItems: "center" }}>
        <Rise><Card>
          <Kicker color={C.lilac}>Job prep · paste a posting</Kicker>
          <div style={{ fontSize: 42, fontWeight: 650, letterSpacing: -1, marginTop: 10 }}>Reverse Engineer Intern</div>
          <div style={{ fontSize: 25, color: C.ink2 }}>Summer 2027 · research lab</div>
          <div style={{ marginTop: 22, background: C.paper2, borderRadius: 18, padding: "18px 22px", fontSize: 22, lineHeight: 1.55, color: C.ink2 }}>
            <Type text="Analyze compiled binaries to understand how they work. Required: assembly, C, a disassembler. Interns work on real offensive cyber problems…" delay={8} cps={70} caret={false} />
          </div>
          <div style={{ marginTop: 22, fontSize: 22, color: C.ink2 }}>What it asks for</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
            {needs.map((s, i) => (
              <Pop key={s} delay={54 + i * 7}><Pill bg={C.lilacSoft} fg={C.lilac} size={21}>{s}</Pill></Pop>
            ))}
          </div>
        </Card></Rise>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <Bubble delay={askAt} width={980} tag={<Pill bg={C.peachSoft} fg={C.peach} size={18}>From the posting · Binary reverse engineering</Pill>}>
            <Type text="You open an unknown binary in Ghidra. How would you find the function that decrypts its config?" delay={askAt + 6} cps={42} />
          </Bubble>
          <Rise delay={gapAt}><Card style={{ display: "flex", gap: 30, alignItems: "center" }}>
            <Ring value={5} max={10} size={150} stroke={15} color={C.sky} delay={gapAt + 6} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 22, color: C.ink2 }}>Your #1 gap for this role</div>
              <div style={{ fontSize: 40, fontWeight: 650, letterSpacing: -1, marginTop: 6 }}>Binary reverse engineering</div>
              <div style={{ fontSize: 22, color: C.ink2, marginTop: 8 }}>Named the way the posting names it, not a generic skill.</div>
            </div>
          </Card></Rise>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 7. prove it + mentors ── */
function Prove({ len }: { len: number }) {
  const logs = ["4625  failed logon   jsmith   203.0.113.45  ×312", "4624  logon (type 10)  jsmith   203.0.113.45", "4672  special privileges  jsmith", "4720  account created   helpdesk2", "4732  added to Administrators  helpdesk2"];
  const mentors: [string, string][] = [
    ["SOC Analyst II", "Penn State alum · 2019"],
    ["Security Engineer", "Penn State alum · 2016"],
    ["Faculty", "College of IST"],
  ];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ padding: "110px 120px", display: "grid", gridTemplateColumns: "1.15fr 0.85fr", gap: 44, alignItems: "center" }}>
        <Rise><Card style={{ position: "relative" }}>
          <Kicker color={C.peach}>Prove it</Kicker>
          <div style={{ fontSize: 36, fontWeight: 650, margin: "8px 0 20px" }}>Brute force, then persistence?</div>
          <div style={{ background: C.paper2, borderRadius: 18, padding: "22px 24px", fontFamily: "Consolas, monospace", fontSize: 22, lineHeight: 1.75 }}>
            {logs.map((l, i) => (
              <div key={l}><Type text={l} delay={10 + i * 14} cps={90} caret={false} /></div>
            ))}
          </div>
          <Pop delay={92} style={{ position: "absolute", right: -26, top: -26 }}>
            <div style={{ width: 150, height: 150, borderRadius: 999, background: C.mint, color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: "rotate(-8deg)", boxShadow: "0 12px 30px rgba(29,122,75,.35)" }}>
              <div style={{ fontSize: 52, fontWeight: 700, lineHeight: 1 }}>8/10</div>
              <div style={{ fontSize: 18, fontWeight: 600 }}>graded</div>
            </div>
          </Pop>
        </Card></Rise>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <Rise delay={f(3.4)}><Kicker>Penn State alumni & faculty mentors</Kicker></Rise>
          {mentors.map(([t, s], i) => (
            <Rise key={t} delay={f(3.8) + i * 10}><Card style={{ padding: 24, display: "flex", alignItems: "center", gap: 20 }}>
              <PersonIcon bg={[C.lilacSoft, C.skySoft, C.peachSoft][i]} fg={[C.lilac, C.sky, C.peach][i]} />
              <div><div style={{ fontSize: 28, fontWeight: 600 }}>{t}</div><div style={{ fontSize: 22, color: C.ink2 }}>{s} · knows SIEM detection</div></div>
            </Card></Rise>
          ))}
          <Rise delay={f(5.4)}><div style={{ fontSize: 24, color: C.ink2 }}>Ask for 15 minutes, on the exact skill.</div></Rise>
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

function PersonIcon({ bg, fg }: { bg: string; fg: string }) {
  return (
    <div style={{ width: 64, height: 64, borderRadius: 999, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    </div>
  );
}

/* ── 8. numbers ── */
function Count({ to, delay, suffix = "", prefix = "" }: { to: number; delay: number; suffix?: string; prefix?: string }) {
  const t = useIn(delay, { damping: 30, stiffness: 50 });
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{prefix}{Math.round(to * t).toLocaleString("en-US")}{suffix}</span>;
}
function Numbers({ len }: { len: number }) {
  const items: [React.ReactNode, string, number][] = [
    [<Count key="q" to={1400} delay={0} suffix="+" />, "interview questions", 0],
    [<Count key="t" to={10} delay={30} />, "tracks, ten interviewers", 30],
    [<Count key="r" to={80} delay={60} />, "hands-on tasks", 60],
  ];
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 500px)", gap: 36 }}>
          {items.map(([n, l, d], i) => (
            <Rise key={i} delay={d}><Card style={{ padding: 44, textAlign: "center" }}>
              <div style={{ fontSize: 112, fontWeight: 650, letterSpacing: -4, lineHeight: 1, whiteSpace: "nowrap" }}>{n}</div>
              <div style={{ fontSize: 28, color: C.ink2, marginTop: 14 }}>{l}</div>
            </Card></Rise>
          ))}
        </div>
      </AbsoluteFill>
    </Scene>
  );
}

/* ── 9. close ── */
function Close({ len }: { len: number }) {
  const g = useIn(0, { damping: 14, stiffness: 90 });
  return (
    <Scene len={len}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30 }}>
        <div style={{ transform: `scale(${lerp(g, 0.7, 1)})`, opacity: g }}><Logo size={140} grow={g} /></div>
        <Rise delay={6}><div style={{ fontSize: 108, fontWeight: 650, letterSpacing: -4 }}>Gapcheck</div></Rise>
        <Rise delay={16}><div style={{ fontSize: 42, color: C.ink2 }}>Find your gap before the interviewer does.</div></Rise>
        <Rise delay={30}><div style={{ display: "flex", gap: 16, marginTop: 20 }}>
          <Pill bg={C.ink} fg={C.paper} size={30}>app.opencoms.org</Pill>
          <Pill bg={C.mintSoft} fg={C.mint} size={30}>Free for students</Pill>
        </div></Rise>
        <Rise delay={44}><div style={{ fontSize: 24, color: C.ink3, marginTop: 30 }}>Built by Team Pingu for the Nittany AI Challenge · A student project, not an official Penn State service</div></Rise>
      </AbsoluteFill>
    </Scene>
  );
}

const VIEWS: Record<(typeof SCENES)[number]["id"], React.FC<{ len: number }>> = { hook: Hook, title: Title, persona: Persona, adapt: Adapt, report: Report, job: Job, prove: Prove, numbers: Numbers, close: Close };

export function Promo() {
  const { fps } = useVideoConfig();
  let at = 0;
  return (
    <AbsoluteFill>
      <Backdrop />
      {SCENES.map((s) => {
        const from = at;
        at += s.len;
        const View = VIEWS[s.id];
        return (
          <Sequence key={s.id} from={from} durationInFrames={s.len} name={s.id}>
            <View len={s.len} />
            <Audio src={staticFile(`vo/${s.id}.mp3`)} startFrom={0} />
            {s.id === "persona" ? (
              <Sequence from={Math.ceil((vo.persona + 0.35) * fps)}>
                <Audio src={staticFile("vo/dana.mp3")} />
              </Sequence>
            ) : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
