import type { ReactNode } from "react";
import type { Accent } from "./cx";
import { Icon } from "./icon";

export const Callout = ({ accent = "pale", icon = "lightbulb", title, children }: { accent?: Accent; icon?: string; title: string; children: ReactNode }) => (
  <aside data-accent={accent} className="flex gap-3 rounded-card border border-accent-line bg-accent-soft p-4 font-ui text-ui-sm">
    <Icon name={icon} className="size-icon shrink-0 text-accent" />
    <div>
      <p className="font-medium">{title}</p>
      <div className="mt-1 text-muted">{children}</div>
    </div>
  </aside>
);

export const Table = ({ head, rows, label }: { head: string[]; rows: ReactNode[][]; label: string }) => (
  <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-card border">
    <table className="w-full text-left text-ui-sm">
      <thead className="bg-panel text-muted">
        <tr>{head.map((h) => <th key={h} scope="col" className="whitespace-nowrap px-4 py-2 font-medium">{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t transition-colors hover:bg-panel">{r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </div>
);
