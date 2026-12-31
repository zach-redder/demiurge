import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { CircleDashedIcon, CircleHalfIcon, CircleIcon, MinusCircleIcon } from "@phosphor-icons/react/dist/ssr";
import type { Canon } from "@/lib/world";
import { titleFace } from "@/lib/title-face";
import { cx, type Accent } from "./cx";
import { Icon } from "./icon";

/** How a type looks. An entry may bring its own icon and color. */
export type TypeLook = { name: string; icon: string; accent: Accent; face: "display" | "reading" };

const canonLook: Record<Canon, { accent: Accent; Shape: typeof CircleIcon; weight: "fill" | "regular" }> = {
  Brainstorm: { accent: "violet", Shape: CircleDashedIcon, weight: "regular" },
  Draft: { accent: "pale", Shape: CircleHalfIcon, weight: "fill" },
  Canon: { accent: "brass", Shape: CircleIcon, weight: "fill" },
  Retired: { accent: "faint", Shape: MinusCircleIcon, weight: "regular" },
};

/** Shape and word carry the status; color only repeats it. */
export function CanonBadge({ status }: { status: Canon }) {
  const { accent, Shape, weight } = canonLook[status];
  return (
    <span data-accent={accent} className="inline-flex items-center gap-1 align-middle text-ui-xs text-accent">
      <Shape aria-hidden weight={weight} className="size-4" />
      {status}
    </span>
  );
}

export const Tag = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex h-6 items-center rounded-full border border-line bg-raised px-2 text-ui-xs text-muted">{children}</span>
);

export const TypeMark = ({ type, size = "md" }: { type: TypeLook; size?: "md" | "lg" }) => (
  <span
    data-accent={type.accent}
    title={type.name}
    className={cx("grid shrink-0 place-items-center rounded-card border border-accent-line bg-accent-soft text-accent shadow-glow", size === "lg" ? "size-12" : "size-8")}
  >
    <Icon name={type.icon} className={size === "lg" ? "size-6" : "size-4"} />
    <span className="sr-only">{type.name}</span>
  </span>
);

export const Avatar = ({ name, accent = "teal" }: { name: string; accent?: Accent }) => (
  <span data-accent={accent} role="img" aria-label={name} className="grid size-8 shrink-0 place-items-center rounded-full border border-accent-line bg-accent-soft text-ui-xs font-medium text-accent">
    {name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}
  </span>
);

const titleSizes = {
  sm: { display: "text-section", reading: "text-section" },
  lg: { display: "text-display-sm md:text-display", reading: "text-title-sm md:text-title" },
};
export function EntryTitle({ title, type, size = "sm", as: As = "h3", className }: {
  title: string; type: TypeLook; size?: keyof typeof titleSizes; as?: "h1" | "h2" | "h3" | "p"; className?: string;
}) {
  const face = titleFace(title, type.face);
  return <As className={cx("font-semibold", face === "display" ? "font-display" : "font-reading", titleSizes[size][face], className)}>{title}</As>;
}

export function EntrySummary({ title, type, summary, canon, face }: { title: string; type: TypeLook; summary: string; canon: Canon; /** Its picture, in place of the type's mark */ face?: ReactNode }) {
  return (
    <div className="flex gap-3">
      {face ?? <TypeMark type={type} />}
      <div className="min-w-0 grow">
        <EntryTitle title={title} type={type} className={canon === "Retired" ? "text-muted line-through decoration-faint" : undefined} />
        <p className="mt-1 text-ui-sm text-muted">{summary}</p>
        <div className="mt-3 flex items-center justify-between gap-3 text-ui-xs text-faint">
          {type.name}
          <CanonBadge status={canon} />
        </div>
      </div>
    </div>
  );
}

export const EntryCard = ({ href, tint, onClick, ...entry }: { href: string; /** Its cover's color */ tint?: string; onClick?: (e: MouseEvent) => void } & Parameters<typeof EntrySummary>[0]) => (
  <Link href={href} onClick={onClick} style={tint ? ({ "--accent": tint } as React.CSSProperties) : undefined} data-accent={entry.type.accent} className="accent-light block rounded-card border bg-panel p-4 shadow-lit transition hover:border-accent-line hover:bg-raised hover:shadow-glow active:translate-y-px">
    <EntrySummary {...entry} />
  </Link>
);

export const InfoBox = ({ rows, label }: { rows: { label: string; value: ReactNode }[]; label: string }) => (
  <dl aria-label={label} className="rounded-card border bg-panel px-4 shadow-lit">
    {rows.map((r) => (
      <div key={r.label} className="grid grid-cols-3 gap-3 border-b py-3 text-ui-sm last:border-b-0">
        <dt className="text-muted">{r.label}</dt>
        <dd className="col-span-2">{r.value}</dd>
      </div>
    ))}
  </dl>
);
