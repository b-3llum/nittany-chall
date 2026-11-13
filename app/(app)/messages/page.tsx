import type { Metadata } from "next";
import { Icon } from "@/components/icons";
import { LinkButton } from "@/components/ui";
import { NotificationToggle } from "@/components/messages/live";

export const metadata: Metadata = { title: "Messages" };

export default function MessagesIndex() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-paper-2 text-ink-3"><Icon name="messages" size={26} /></span>
      <p className="t-card">Pick a conversation</p>
      <p className="t-small measure text-ink-2">When a mentor accepts your request, you can message here to set up your 15-minute chat.</p>
      <LinkButton href="/mentors" size="sm" variant="secondary">Find a mentor</LinkButton>
      <div className="mt-2"><NotificationToggle /></div>
    </div>
  );
}
