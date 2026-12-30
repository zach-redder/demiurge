"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import { Tabs as RTabs } from "radix-ui";
import { cx } from "./cx";
import { Icon } from "./icon";
import { Tooltip } from "./overlays";

export function Tabs({ tabs, label, defaultValue, ...control }: { tabs: { value: string; label: string; content: ReactNode }[]; label: string; defaultValue?: string; value?: string; onValueChange?: (v: string) => void }) {
  return (
    <RTabs.Root {...(control.value === undefined ? { defaultValue: defaultValue ?? tabs[0].value } : control)}>
      <RTabs.List aria-label={label} className="flex overflow-x-auto border-b px-1">
        {tabs.map((t) => (
          <RTabs.Trigger
            key={t.value}
            value={t.value}
            className="-mb-px h-control shrink-0 border-b-2 border-transparent px-3 text-ui-sm text-muted -outline-offset-2 transition-colors hover:text-text max-md:h-touch data-[state=active]:border-brass data-[state=active]:text-text"
          >
            {t.label}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
      {tabs.map((t) => (
        <RTabs.Content key={t.value} value={t.value} className="pt-4 data-[state=active]:animate-fade-in">{t.content}</RTabs.Content>
      ))}
    </RTabs.Root>
  );
}

export const Breadcrumb = ({ trail, label = "Breadcrumb" }: { label?: string; trail: { label: string; href?: string }[] }) => (
  <nav aria-label={label}>
    <ol className="flex flex-wrap items-center gap-1 text-ui-sm text-muted">
      {trail.map((t, i) => (
        <li key={t.label} className="flex items-center gap-1">
          {i > 0 && <CaretRightIcon aria-hidden className="size-3 text-faint" />}
          {t.href ? <Link href={t.href} className="rounded-control transition-colors hover:text-text">{t.label}</Link> : <span aria-current="page" className="text-text">{t.label}</span>}
        </li>
      ))}
    </ol>
  </nav>
);

export function SidebarItem({ href, icon, label, current, collapsed, onNavigate }: {
  href: string; icon: string; label: string; current?: boolean; collapsed?: boolean; onNavigate?: () => void;
}) {
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={current ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={cx(
        "relative flex h-control items-center gap-3 rounded-control pl-4 text-ui-sm transition-colors max-md:h-touch",
        current ? "bg-raised text-text shadow-lit" : "text-muted hover:bg-raised hover:text-text",
      )}
    >
      {current && <span aria-hidden className="engraved-mark absolute inset-y-2 left-1" />}
      <Icon name={icon} className={cx("size-icon shrink-0", current && "text-brass")} />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
  return collapsed ? <Tooltip label={label} side="right">{link}</Tooltip> : link;
}
