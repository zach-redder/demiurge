import type { ReactNode } from "react";
import { CheckIcon, CircleNotchIcon, WarningCircleIcon, WifiSlashIcon } from "@phosphor-icons/react/dist/ssr";
import { Sky } from "./atmosphere";
import { cx } from "./cx";
import { Icon } from "./icon";

export type SaveState = "saved" | "saving" | "offline" | "stopped";
const saves = {
  saved: { text: "Saved", Glyph: CheckIcon, cls: "text-muted" },
  saving: { text: "Saving", Glyph: CircleNotchIcon, cls: "text-muted" },
  offline: { text: "Not saving", Glyph: WifiSlashIcon, cls: "text-ember" },
  stopped: { text: "Not saved", Glyph: WarningCircleIcon, cls: "text-ember" },
};
export function SaveIndicator({ state }: { state: SaveState }) {
  const { text, Glyph, cls } = saves[state];
  return (
    <span role="status" data-problem={(state !== "saved" && state !== "saving") || undefined} className={cx("inline-flex items-center gap-1 text-ui-xs", cls)}>
      <Glyph aria-hidden className={cx("size-4", state === "saving" && "animate-turn motion-reduce:animate-none")} />
      {text}
    </span>
  );
}

export const OfflineBanner = () => (
  <div role="alert" data-accent="ember" className="flex animate-fade-in items-center gap-3 border-b border-accent-line bg-accent-soft px-4 py-2 text-ui-sm">
    <WifiSlashIcon aria-hidden className="size-icon shrink-0 text-accent" />
    <p><strong className="font-medium">You’re offline.</strong> What you type on a page is kept on this computer and saved when the connection returns.</p>
  </div>
);

export const Skeleton = ({ className }: { className?: string }) => (
  <span aria-hidden className={cx("block rounded-control bg-raised", className)} />
);

export const Progress = ({ value, label }: { value: number; label: string }) => (
  <div className="grid gap-2">
    <div className="flex justify-between text-ui-sm"><span>{label}</span><span className="tabular-nums text-muted">{value}%</span></div>
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-1 overflow-hidden rounded-full bg-line">
      <div className="h-full origin-left bg-brass transition-transform" style={{ transform: `scaleX(${value / 100})` }} />
    </div>
  </div>
);

export const EmptyState = ({ icon, title, children, action }: { icon: string; title: string; children: ReactNode; action?: ReactNode }) => (
  <div className="relative isolate overflow-hidden rounded-card border px-6 shadow-lit py-12">
    <Sky seed={title.length} />
    <Icon name={icon} className="size-8 text-brass" />
    <h2 className="mt-4 font-reading text-title-sm font-semibold">{title}</h2>
    <div className="mt-2 max-w-measure text-ui text-muted">{children}</div>
    {action && <div className="mt-6">{action}</div>}
  </div>
);

export const ErrorState = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <div role="alert" className="flex gap-3 rounded-card border border-danger/40 bg-panel p-4">
    <WarningCircleIcon aria-hidden className="size-icon shrink-0 text-danger" />
    <div>
      <p className="text-ui-sm font-medium">{title}</p>
      <div className="mt-1 text-ui-sm text-muted">{children}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  </div>
);
