import { BadgeCheck, Globe, Link2, Lock } from "lucide-react";
import type { EventStatus } from "@/lib/queries/events";
import type { Visibility } from "@/lib/queries/trails";

const base =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-medium";

export function SampleTag() {
  return (
    <span className={`${base} border-rule text-soft`} title="Made up to show how the app works">
      Sample
    </span>
  );
}

export function OfficialTag() {
  return (
    <span className={`${base} border-good text-good`} title="Run by its verified owner">
      <BadgeCheck aria-hidden size={13} />
      Official
    </span>
  );
}

const VISIBILITY = {
  private: { label: "Only me", icon: Lock },
  unlisted: { label: "Link only", icon: Link2 },
  public: { label: "Public", icon: Globe },
} as const;

export function VisibilityTag({ visibility }: { visibility: Visibility }) {
  const { label, icon: Icon } = VISIBILITY[visibility];
  return (
    <span className={`${base} border-rule text-soft`}>
      <Icon aria-hidden size={12} />
      {label}
    </span>
  );
}

const STATUS = {
  live: { label: "On now", className: "border-transparent bg-signal text-on-signal" },
  upcoming: { label: "Coming up", className: "border-soft" },
  ended: { label: "Ended", className: "border-rule text-soft" },
} as const;

export function EventStatusTag({ status }: { status: EventStatus }) {
  return <span className={`${base} ${STATUS[status].className}`}>{STATUS[status].label}</span>;
}
