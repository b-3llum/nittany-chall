import { cookies } from "next/headers";
import { CommandPalette } from "@/components/shell/command-palette";
import type { Theme } from "@/components/theme-switch";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import type { NavGroup, QuickAction } from "@/components/shell/types";
import { isAdmin } from "@/lib/admin";
import { BRAND } from "@/lib/brand";
import { TRACKS } from "@/lib/content/tracks";
import { getViewer } from "@/lib/identity";
import { newDrill, startFullInterview } from "@/lib/interview/actions";
import { unreadTotal } from "@/lib/messages";
import { LiveMessages } from "@/components/messages/live";
import { latestGap } from "@/lib/progress";

const ROLE_LABEL: Record<string, string> = { student: "Student", mentor: "Mentor", faculty: "Faculty", admin: "Admin" };

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  const u = viewer.user;
  const role = u?.role ?? "student";
  const [admin, unread, gap] = await Promise.all([
    u ? isAdmin(viewer) : false,
    u ? unreadTotal(u.id).catch(() => 0) : 0,
    role === "student" ? latestGap(viewer) : null,
  ]);

  // Sections follow a student's order of operation: see where you stand -> interview -> improve -> get help.
  const overview: NavGroup = { label: "Overview", items: [{ href: "/home", label: "Overview", icon: "overview", mobile: true }] };
  const sections: NavGroup[] =
    role === "mentor"
      ? [
          overview,
          { label: "Mentoring", items: [
            { href: "/messages", label: "Messages", icon: "messages", badge: unread, mobile: true },
            { href: "/mentors", label: "Mentor directory", icon: "mentors", mobile: true },
            { href: `/u/${u!.id}`, label: "My public profile", icon: "cap", mobile: true },
          ] },
        ]
      : role === "faculty"
        ? [overview, { label: "Students", items: [
            { href: "/skills", label: "Skills", icon: "skills", mobile: true },
            { href: "/mentors", label: "Mentors", icon: "mentors", mobile: true },
          ] }]
        : [
            overview,
            { label: "Interview", icon: "mic", collapsible: true, items: [
              { href: "/interviews", label: "Interviews", icon: "mic", mobile: true },
              ...(u ? [{ href: "/profile", label: "Resume", icon: "file" as const }, { href: "/jobs", label: "Job prep", icon: "briefcase" as const }] : []),
            ] },
            { label: "Improve", icon: "practice", collapsible: true, items: [
              { href: "/practice", label: "Practice", icon: "practice", mobile: true },
              { href: "/skills", label: "Skills", icon: "skills" },
              { href: "/planner", label: "Planner", icon: "planner" },
            ] },
            { label: "Connect", icon: "mentors", collapsible: true, items: [
              { href: "/mentors", label: "Mentors", icon: "mentors", mobile: true },
              ...(u ? [{ href: "/messages", label: "Messages", icon: "messages" as const, badge: unread }] : []),
            ] },
          ];

  const groups: NavGroup[] = [
    ...sections,
    {
      label: "Account",
      account: true,
      items: [
        ...(u ? [{ href: "/settings", label: "Settings", icon: "settings" as const }] : []),
        ...(admin ? [{ href: "/admin", label: "Admin", icon: "shield" as const }] : []),
        ...(role !== "mentor" ? [{ href: "/mentors/join", label: "Become a mentor", icon: "cap" as const }] : []),
      ],
    },
  ].filter((g) => g.items.length);

  const actions: QuickAction[] =
    role === "student" && u
      ? [
          ...TRACKS.map((t) => ({ label: `Start a full interview`, hint: t.name, icon: "mic" as const, action: startFullInterview.bind(null, t.id), pendingText: "Setting up your interview" })),
          ...(gap ? [{ label: "New drill on my #1 gap", hint: TRACKS.find((t) => t.id === gap.trackId)?.gaps[gap.gap]?.concept_name, icon: "bolt" as const, action: newDrill.bind(null, gap.trackId, gap.gap), pendingText: "Writing your drill" }] : []),
        ]
      : [];

  const t = (await cookies()).get("theme")?.value;
  const theme: Theme = t === "light" || t === "dark" ? t : "system";
  const shellUser =u ? { name: u.name, email: u.email, roleLabel: admin ? `${ROLE_LABEL[role] ?? role} · Admin` : ROLE_LABEL[role] ?? role } : null;

  const shell = (
    <div className="frame-glow flex min-h-dvh">
      <Sidebar groups={groups} user={shellUser} brand={BRAND.name} theme={theme} />
      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <div className="flex min-h-dvh flex-1 flex-col bg-paper md:min-h-[calc(100dvh-16px)] md:rounded-[20px] md:border md:border-rule md:shadow-[var(--shadow)]">
          <Topbar groups={groups} user={shellUser} />
          <main className="flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-12">{children}</main>
        </div>
      </div>
      <MobileNav groups={groups} signedIn={!!u} theme={theme} />
      <CommandPalette groups={groups} actions={actions} />
    </div>
  );
  // signed-in people get live message updates (badge, pop-ups, open conversations)
  return u ? <LiveMessages initialUnread={unread}>{shell}</LiveMessages> : shell;
}
