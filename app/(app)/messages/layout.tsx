import { redirect } from "next/navigation";
import { MessagesFrame, ThreadLink } from "@/components/messages/frame";
import { Avatar, Pill } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { getViewer } from "@/lib/identity";
import { threadsFor } from "@/lib/messages";

const STATUS_TONE = { pending: "lemon", accepted: "mint", declined: "neutral", expired: "neutral" } as const;

export default async function MessagesLayout({ children }: LayoutProps<"/messages">) {
  const viewer = await getViewer();
  if (!viewer.user) redirect("/sign-in?next=/messages");
  const threads = await threadsFor(viewer.user.id);

  const list = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-3 pt-6">
        <h1 className="t-title">Messages</h1>
        <p className="t-meta mt-1">{threads.length ? "Your mentor conversations" : "Conversations start with a mentor request"}</p>
      </div>
      <ul className="scroll-quiet flex-1 overflow-y-auto px-2 pb-4">
        {threads.map((t) => (
          <li key={t.id}>
            <ThreadLink href={`/messages/${t.id}`}>
              <Avatar name={t.other.name} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[14px] font-medium">{t.other.name}</p>
                  <span className="t-meta shrink-0">{shortDate(t.last.at)}</span>
                </div>
                <p className="t-meta truncate">{t.other.subtitle}</p>
                <div className="mt-1 flex items-center gap-2">
                  <p className={`min-w-0 flex-1 truncate text-[13px] ${t.unread ? "font-medium text-ink" : "text-ink-2"}`}>
                    {t.last.mine ? "You: " : ""}
                    {t.last.body}
                  </p>
                  {t.unread ? <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" /> : <Pill tone={STATUS_TONE[t.status]}>{t.status}</Pill>}
                </div>
              </div>
            </ThreadLink>
          </li>
        ))}
      </ul>
    </div>
  );
  return <MessagesFrame list={list}>{children}</MessagesFrame>;
}
