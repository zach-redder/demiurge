"use client";

import { ListIcon, MagnifyingGlassIcon, SidebarIcon, SidebarSimpleIcon, SignOutIcon } from "@phosphor-icons/react/dist/ssr";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { IconButton, Kbd } from "@/components/ui/button";
import { CommandPalette, type PaletteAction } from "@/components/ui/command-palette";
import { OfflineBanner } from "@/components/ui/feedback";
import { SidebarItem, Tabs } from "@/components/ui/nav";
import { Drawer, Tooltip } from "@/components/ui/overlays";
import { authClient } from "@/lib/auth-client";
import { PANELS_COOKIE, writePanels, type Panels } from "@/lib/panels";
import { sections } from "@/lib/sections";

const places = [
  { href: "/", icon: "house", label: "Home" },
  { href: "/inbox", icon: "tray", label: "Inbox" },
  ...sections.map((s) => ({ href: `/${s.slug}`, icon: s.icon, label: s.label })),
];
const isAt = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

async function signOut() {
  await authClient.signOut();
  // A full load, so nothing of the old session stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/sign-in");
}

const watchConnection = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
};
const useOnline = () => useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);

function Places({ path, collapsed, onSearch, onNavigate }: { path: string; collapsed?: boolean; onSearch: () => void; onNavigate?: () => void }) {
  return (
    <div className="flex min-h-0 grow flex-col gap-4 overflow-y-auto p-2">
      {collapsed ? (
        <Tooltip label="Search" keys="Ctrl K" side="right"><IconButton label="Search" onClick={onSearch} className="self-center"><MagnifyingGlassIcon /></IconButton></Tooltip>
      ) : (
        <button type="button" onClick={onSearch} className="flex h-control shrink-0 items-center gap-3 rounded-control border border-line bg-canvas pl-4 pr-2 text-ui-sm text-muted shadow-well transition hover:border-control hover:text-text max-md:h-touch">
          <MagnifyingGlassIcon aria-hidden className="size-4" /><span className="grow text-left">Search</span><Kbd>Ctrl K</Kbd>
        </button>
      )}
      <nav aria-label="Sections">
        <ul className="grid gap-1">
          {places.map((p) => (
            <li key={p.href} className={p.href === "/inbox" ? "mb-3" : undefined}>
              <SidebarItem {...p} current={isAt(path, p.href)} collapsed={collapsed} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </nav>
      {!collapsed && (
        <section aria-label="Pinned" className="mt-auto border-t px-2 pt-4">
          <h2 className="text-ui-xs font-medium text-muted">Pinned</h2>
          <p className="mt-1 pb-2 text-ui-xs text-faint">Pages you pin stay here, one click away.</p>
        </section>
      )}
    </div>
  );
}

const note = (text: string) => <p className="px-4 text-ui-sm text-muted">{text}</p>;
const AsideTabs = () => (
  <Tabs label="About this page" tabs={[
    { value: "backlinks", label: "Backlinks", content: note("Open an entry to see everything that links to it.") },
    { value: "links", label: "Links", content: note("Open an entry to see everything it links to.") },
    { value: "timeline", label: "Timeline", content: note("Open an entry to see its dated events.") },
    { value: "outline", label: "Outline", content: note("Open an entry to jump between its headings.") },
  ]} />
);

export function Shell({ panels: initial, children }: { panels: Panels; children: ReactNode }) {
  const path = usePathname(), router = useRouter(), online = useOnline();
  const [panels, setPanels] = useState(initial);
  const [open, setOpen] = useState<"palette" | "menu" | "aside" | null>(null);
  const show = (what: NonNullable<typeof open>) => (on: boolean) => setOpen(on ? what : null);

  const toggle = useCallback((which: keyof Panels) => {
    const styles = getComputedStyle(document.documentElement);
    const wide = (name: string) => window.matchMedia(`(min-width: ${styles.getPropertyValue(name)})`).matches;
    if (!wide(which === "sidebar" ? "--breakpoint-md" : "--breakpoint-lg")) return setOpen(which === "sidebar" ? "menu" : "aside");
    setPanels((p) => ({ ...p, [which]: !p[which] }));
  }, []);

  useEffect(() => {
    document.cookie = `${PANELS_COOKIE}=${writePanels(panels)}; path=/; max-age=31536000; samesite=lax`;
  }, [panels]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key.toLowerCase() === "k" && !e.shiftKey) { e.preventDefault(); setOpen((o) => (o === "palette" ? null : "palette")); }
      if (e.code === "Backslash") { e.preventDefault(); toggle(e.shiftKey ? "aside" : "sidebar"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const actions = useMemo<PaletteAction[]>(() => [
    ...places.map((p) => ({ group: "Go to", label: p.label, icon: p.icon, run: () => router.push(p.href) })),
    { group: "View", label: "Show or hide the sidebar", icon: "compass", keys: "Ctrl \\", run: () => toggle("sidebar") },
    { group: "View", label: "Show or hide the side panel", icon: "compass", keys: "Ctrl Shift \\", words: ["backlinks", "links", "outline"], run: () => toggle("aside") },
    { group: "View", label: "Component sheet", icon: "palette", words: ["design", "tokens"], run: () => router.push("/design") },
    { group: "Account", label: "Sign out", icon: "shield", run: signOut },
  ], [router, toggle]);

  const here = places.find((p) => isAt(path, p.href))?.label;
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-control bg-overlay px-4 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to the page</a>
      <aside aria-label="Sidebar" className={`sticky top-0 flex h-dvh shrink-0 flex-col border-r bg-panel max-md:hidden ${panels.sidebar ? "w-sidebar" : "w-rail"}`}>
        <div className={`flex h-12 shrink-0 items-center ${panels.sidebar ? "justify-between pl-6 pr-2" : "justify-center"}`}>
          {panels.sidebar && <span className="font-display text-section font-semibold">Demiurge</span>}
          <Tooltip label={panels.sidebar ? "Collapse" : "Expand"} keys="Ctrl \" side="right">
            <IconButton label={panels.sidebar ? "Collapse the sidebar" : "Expand the sidebar"} onClick={() => toggle("sidebar")}><SidebarSimpleIcon /></IconButton>
          </Tooltip>
        </div>
        <Places path={path} collapsed={!panels.sidebar} onSearch={() => setOpen("palette")} />
        <div className={`border-t p-2 ${panels.sidebar ? "" : "grid justify-center"}`}>
          <Tooltip label="Sign out" side="right"><IconButton label="Sign out" onClick={signOut}><SignOutIcon /></IconButton></Tooltip>
        </div>
      </aside>

      <div className="flex min-w-0 grow flex-col">
        {!online && <OfflineBanner />}
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-1 border-b bg-canvas px-2 md:pl-6">
          <IconButton label="Open the menu" className="md:hidden" onClick={() => setOpen("menu")}><ListIcon /></IconButton>
          <p className="min-w-0 grow truncate text-ui-sm text-muted">{here}</p>
          <IconButton label="Search" className="md:hidden" onClick={() => setOpen("palette")}><MagnifyingGlassIcon /></IconButton>
          <Tooltip label="Side panel" keys="Ctrl Shift \">
            <IconButton label="Side panel" aria-pressed={panels.aside} onClick={() => toggle("aside")}><SidebarIcon className="-scale-x-100" /></IconButton>
          </Tooltip>
        </header>
        <div id="main" tabIndex={-1} className="grow outline-none">{children}</div>
      </div>

      {panels.aside && (
        <aside aria-label="Side panel" className="sticky top-0 h-dvh w-aside shrink-0 animate-fade-in overflow-y-auto border-l bg-panel pt-2 max-lg:hidden"><AsideTabs /></aside>
      )}

      <Drawer side="left" title="Demiurge" open={open === "menu"} onOpenChange={show("menu")}>
        <Places path={path} onSearch={() => setOpen("palette")} onNavigate={() => setOpen(null)} />
        <div className="border-t p-2"><button type="button" onClick={signOut} className="flex h-touch w-full items-center gap-3 rounded-control pl-4 text-ui-sm text-muted transition hover:bg-raised hover:text-text"><SignOutIcon aria-hidden className="size-icon" />Sign out</button></div>
      </Drawer>
      <Drawer side="right" title="This page" open={open === "aside"} onOpenChange={show("aside")}><AsideTabs /></Drawer>
      <CommandPalette open={open === "palette"} onOpenChange={show("palette")} actions={actions} />
    </div>
  );
}
