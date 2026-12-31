"use client";

import { ArrowsInIcon, EyeSlashIcon, FeatherIcon, PencilLineIcon, SparkleIcon, ListIcon, MagnifyingGlassIcon, SidebarIcon, SidebarSimpleIcon, SignOutIcon } from "@phosphor-icons/react/dist/ssr";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AssistantPanel, type AssistantTab } from "@/components/assistant/panel";
import { useAssistant } from "@/components/assistant/context";
import { EdgeSky } from "@/components/ui/atmosphere";
import { Button, IconButton, Kbd } from "@/components/ui/button";
import type { PaletteAction } from "@/components/ui/command-palette";
import { OfflineBanner } from "@/components/ui/feedback";
import { SidebarItem, Tabs } from "@/components/ui/nav";
import { Drawer, Tooltip } from "@/components/ui/overlays";
import { Beside } from "@/components/world/beside";
import { CaptureDialog } from "@/components/world/capture";
import { ShellContext, useWorld, type AsideTab } from "@/components/world/context";
import { listen, listenOrPause, Player } from "@/components/world/listen";
import { NewPageDialog } from "@/components/world/new-page";
import { Palette } from "@/components/world/palette";
import { followPresenting, present, usePresenting } from "@/components/world/presenting";
import { useToast } from "@/components/ui/toast";
import { arrived } from "@/components/world/travel";
import { popupOpen } from "@/components/ui/popup-open";
import { wide } from "@/components/ui/wide";
import { toParams } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { PANELS_COOKIE, writePanels, type Panels } from "@/lib/panels";
import { sections, tools } from "@/lib/sections";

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


function PinnedPages({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  const { pages, views } = useWorld().pinned;
  if (!pages.length && !views.length) return <p className="mt-1 px-2 pb-2 text-ui-xs text-faint">Pages you pin stay here, one click away.</p>;
  return (
    <ul className="mt-2 grid gap-1">
      {pages.map((p) => <li key={p.id}><SidebarItem href={`/e/${p.id}`} icon={p.icon} label={p.title || "Untitled"} current={path === `/e/${p.id}`} onNavigate={onNavigate} /></li>)}
      {views.map((v) => <li key={v.id}><SidebarItem href={`/search?${toParams(v.filters)}`} icon="stack" label={v.name} onNavigate={onNavigate} /></li>)}
    </ul>
  );
}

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
            <li key={p.href} className={p.href === "/inbox" ? "mb-3" : undefined} {...(p.href === "/inbox" ? { "data-edits": true } : {})}>
              <SidebarItem {...p} current={isAt(path, p.href)} collapsed={collapsed} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </nav>
      {!collapsed && (
        <section aria-label="Pinned" className="mt-auto border-t pt-4">
          <h2 className="px-2 text-ui-xs font-medium text-muted">Pinned</h2>
          <PinnedPages path={path} onNavigate={onNavigate} />
        </section>
      )}
    </div>
  );
}

const note = (text: string) => <p className="px-4 text-ui-sm text-muted">{text}</p>;
const noPage: AsideTab[] = [
  { value: "backlinks", label: "Backlinks", content: note("Open a page to see everything that links to it.") },
  { value: "links", label: "Links", content: note("Open a page to see everything it links to.") },
  { value: "timeline", label: "Timeline", content: note("Open a page to see its dated events.") },
  { value: "outline", label: "Outline", content: note("Open a page to jump between its headings.") },
];

/** Only pages with a text can be written on in peace. */
const hasText = (path: string) => /^\/e\/[^/]+(\/work)?$/.test(path);
/** All that's left around the words: whether they're saved, and the way out. It fades while typing, unless something is wrong. */
function FocusBar({ slot, onLeave }: { slot: (el: HTMLElement | null) => void; onLeave: () => void }) {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && (e.target as HTMLElement).isContentEditable) setTyping(true); }, move = (e: PointerEvent) => { if (e.movementX || e.movementY) setTyping(false); }, seen = () => setTyping(false);
    window.addEventListener("keydown", key); window.addEventListener("pointermove", move); window.addEventListener("focusin", seen);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointermove", move); window.removeEventListener("focusin", seen); };
  }, []);
  return (
    <header className="fixed right-4 top-2 z-20 flex animate-fade-in items-center gap-1 print:hidden">
      <div ref={slot} data-quiet={typing || undefined} className="quietly rounded-control bg-canvas px-2" />
      <Tooltip label="Leave focus" keys="Esc"><IconButton label="Leave focus" data-quiet={typing || undefined} className="quietly" onClick={onLeave}><ArrowsInIcon /></IconButton></Tooltip>
    </header>
  );
}

export function Shell({ panels: initial, children }: { panels: Panels; children: ReactNode }) {
  const path = usePathname(), router = useRouter(), online = useOnline(), presenting = usePresenting(), toast = useToast();
  const [panels, setPanels] = useState(initial);
  const [open, setOpen] = useState<"palette" | "menu" | "aside" | "capture" | null>(null), [fresh, setFresh] = useState<{ typeId?: string; title?: string } | null>(null);
  const [tabs, setAside] = useState<AsideTab[] | null>(null), [beside, setBeside] = useState<string | null>(null), [focusOn, setFocusOn] = useState<string | null>(null), [slot, setSlot] = useState<HTMLElement | null>(null);
  const { desk, s: { editing, notes, active, job } } = useAssistant(), [assist, setAssist] = useState<AssistantTab | null>(null), found = active ? notes[active]?.length ?? 0 : 0;
  // Focus belongs to one page: going anywhere else brings everything back.
  const focus = focusOn === path;
  const show = (what: NonNullable<typeof open>) => (on: boolean) => setOpen(on ? what : null);

  const toggle = useCallback((which: keyof Panels) => {
    if (!wide(which === "sidebar" ? "--breakpoint-md" : "--breakpoint-lg")) return setOpen(which === "sidebar" ? "menu" : "aside");
    setPanels((p) => ({ ...p, [which]: !p[which] }));
  }, []);

  const capture = useCallback(() => setOpen("capture"), []), newPage = useCallback((start: { typeId?: string; title?: string } = {}) => setFresh(start), []);
  const openBeside = useCallback((id: string) => { setBeside(id); if (wide("--breakpoint-lg")) setPanels((p) => ({ ...p, aside: true })); else setOpen("aside"); }, []);
  const openAssistant = useCallback((tab: AssistantTab) => { setBeside(null); setAssist(tab); if (wide("--breakpoint-lg")) setPanels((p) => ({ ...p, aside: true })); else setOpen("aside"); }, []);
  const setMode = useCallback((on: boolean) => { desk.setEditing(on); if (on && wide("--breakpoint-lg")) openAssistant("notes"); }, [desk, openAssistant]);
  const setPresenting = useCallback((on: boolean) => void present(on).then((done) => { if (!done) toast({ title: "Something isn’t saved yet", description: "Wait until the page says it’s saved, then try again.", error: true }); }), [toast]);
  useEffect(followPresenting, []);
  const shell = useMemo(() => ({ newPage, capture, openBeside, setAside, focus, setFocus: (on: boolean) => setFocusOn(on ? path : null), slot }), [newPage, capture, openBeside, focus, path, slot]);

  useEffect(() => {
    document.cookie = `${PANELS_COOKIE}=${writePanels(panels)}; path=/; max-age=31536000; samesite=lax`;
  }, [panels]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyN" && !presenting) { e.preventDefault(); if (e.shiftKey) newPage(); else capture(); }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyE" && !presenting) { e.preventDefault(); setMode(!desk.state.editing); }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyA") { e.preventDefault(); openAssistant("ask"); }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "KeyR") { e.preventDefault(); listenOrPause(); }
      if (e.key === "F9" && !e.ctrlKey && !e.altKey && !e.metaKey && hasText(path)) { e.preventDefault(); setFocusOn((f) => (f === path ? null : path)); }
      // Whatever else is open takes Escape first.
      if (e.key === "Escape" && focus && !e.defaultPrevented && !popupOpen()) setFocusOn(null);
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key.toLowerCase() === "k" && !e.shiftKey) { e.preventDefault(); setOpen((o) => (o === "palette" ? null : "palette")); }
      if (e.code === "Backslash") { e.preventDefault(); toggle(e.shiftKey ? "aside" : "sidebar"); }
      if (e.shiftKey && e.code === "KeyF" && hasText(path)) { e.preventDefault(); setFocusOn((f) => (f === path ? null : path)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, capture, newPage, path, desk, setMode, openAssistant, presenting, focus]);

  const actions = useMemo<PaletteAction[]>(() => [
    ...places.map((p) => ({ group: "Go to", label: p.label, icon: p.icon, run: () => router.push(p.href) })),
    ...tools.filter((t) => !presenting || !t.yours).map((t) => ({ group: "Go to", label: t.label, icon: t.icon, words: t.words, onlyWhenTyped: true, run: () => router.push(t.href) })),
    ...(presenting ? [] : [
    { group: "Create", label: "Capture an idea", icon: "feather", keys: "Alt N", words: ["new", "note", "inbox"], run: capture },
    { group: "Create", label: "New page", icon: "note", keys: "Alt Shift N", words: ["create", "entry"], run: () => newPage() },
    { group: "Assistant", label: editing ? "Switch to Writing" : "Switch to Editing", icon: "feather", keys: "Alt E", words: ["mode", "grammar", "spelling", "editor", "proofread"], run: () => setMode(!editing) },
    ]),
    { group: "View", label: presenting ? "Stop presenting" : "Present your world", icon: "eye", words: ["presentation", "secrets", "hide", "show", "audience", "share"], run: () => setPresenting(!presenting) },
    { group: "Assistant", label: "Ask your world", icon: "sparkle", keys: "Alt A", words: ["question", "claude", "assistant", "chat"], run: () => openAssistant("ask") },
    ...(presenting ? [] : [{ group: "Assistant", label: "Find ideas for this page", icon: "lightbulb", words: ["openings", "question", "assistant"], onlyWhenTyped: true, run: () => openAssistant("ideas") }]),
    ...(hasText(path) ? [
      { group: "View", label: focus ? "Leave focus" : "Focus on the text", icon: "feather", keys: "F9", words: ["write", "distraction", "zen", "quiet"], run: () => setFocusOn(focus ? null : path) },
      { group: "View", label: "Read aloud", icon: "music", keys: "Alt R", words: ["listen", "speak", "voice", "hear", "speech"], run: () => void listen() },
    ] : []),
    { group: "View", label: "Show or hide the sidebar", icon: "compass", keys: "Ctrl \\", run: () => toggle("sidebar") },
    { group: "View", label: "Show or hide the side panel", icon: "compass", keys: "Ctrl Shift \\", words: ["backlinks", "links", "outline"], run: () => toggle("aside") },
    { group: "View", label: "Component sheet", icon: "palette", words: ["design", "tokens"], run: () => router.push("/design") },
    { group: "Account", label: "Sign out", icon: "shield", run: signOut },
  ], [router, toggle, capture, newPage, editing, setMode, openAssistant, presenting, setPresenting, path, focus]);

  const here = places.find((p) => isAt(path, p.href))?.label ?? tools.find((t) => isAt(path, t.href))?.label;
  const side = beside ? <Beside id={beside} onClose={() => setBeside(null)} /> : assist ? <AssistantPanel tab={assist} onTab={setAssist} onClose={() => setAssist(null)} /> : <Tabs label="About this page" tabs={tabs ?? noPage} />;
  return (
    <ShellContext value={shell}>
    <div data-presenting={presenting || undefined} data-writing={focus || undefined} onClickCapture={arrived} onKeyDownCapture={arrived} className="flex min-h-dvh">
      {focus && <EdgeSky />}
      <a href="#main" className="sr-only z-50 rounded-control bg-overlay px-4 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to the page</a>
      <aside aria-label="Sidebar" className={`print:hidden sticky top-0 flex h-dvh shrink-0 flex-col border-r bg-panel max-md:hidden ${focus ? "hidden" : "animate-fade-in"} ${panels.sidebar ? "w-sidebar" : "w-rail"}`}>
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
        {focus ? <FocusBar slot={setSlot} onLeave={() => setFocusOn(null)} /> : <header className="print:hidden sticky top-0 z-20 flex h-12 shrink-0 items-center gap-1 border-b bg-canvas px-2 md:pl-6">
          <IconButton label="Open the menu" className="md:hidden" onClick={() => setOpen("menu")}><ListIcon /></IconButton>
          <p className="min-w-0 grow truncate text-ui-sm text-muted">{here}</p>
          <div ref={setSlot} className="px-2" />
          {presenting ? <Button size="sm" onClick={() => setPresenting(false)} className="border-brass text-brass"><EyeSlashIcon aria-hidden className="size-icon" />Stop presenting</Button> : <Tooltip label={editing ? "Notes are on. Back to Writing" : "Turn the editor’s notes on"} keys="Alt E">
            <Button size="sm" look="quiet" data-editing={editing} onClick={() => setMode(!editing)} className="data-[editing=true]:bg-raised data-[editing=true]:text-brass max-md:px-2"><PencilLineIcon aria-hidden className="size-icon" /><span className="max-md:sr-only">{editing ? "Editing" : "Writing"}</span>{editing && found > 0 && <span className="relative tabular-nums"> {found}<span className="sr-only"> {found === 1 ? "note" : "notes"}</span></span>}</Button>
          </Tooltip>}
          <Tooltip label="Assistant" keys="Alt A"><IconButton label="Assistant" aria-pressed={Boolean(assist) && !beside && panels.aside} onClick={() => (assist && !beside && panels.aside && wide("--breakpoint-lg") ? setAssist(null) : openAssistant(editing ? "notes" : "ask"))}><SparkleIcon className={job ? "animate-pulse motion-reduce:animate-none" : undefined} /></IconButton></Tooltip>
          {!presenting && <Tooltip label="Capture an idea" keys="Alt N"><IconButton label="Capture an idea" onClick={capture}><FeatherIcon /></IconButton></Tooltip>}
          <IconButton label="Search" className="md:hidden" onClick={() => setOpen("palette")}><MagnifyingGlassIcon /></IconButton>
          <Tooltip label="Side panel" keys="Ctrl Shift \">
            <IconButton label="Side panel" aria-pressed={panels.aside} onClick={() => toggle("aside")}><SidebarIcon className="-scale-x-100" /></IconButton>
          </Tooltip>
        </header>}
        <div id="main" tabIndex={-1} className={`grow outline-none ${focus ? "animate-fade-in" : ""}`}>{children}</div>
      </div>

      {panels.aside && !focus && (
        <aside aria-label="Side panel" className="print:hidden sticky top-0 h-dvh w-aside shrink-0 animate-fade-in overflow-y-auto border-l bg-panel pt-2 max-lg:hidden">{side}</aside>
      )}

      <Drawer side="left" title="Demiurge" open={open === "menu"} onOpenChange={show("menu")}>
        <Places path={path} onSearch={() => setOpen("palette")} onNavigate={() => setOpen(null)} />
        <div className="border-t p-2"><button type="button" onClick={signOut} className="flex h-touch w-full items-center gap-3 rounded-control pl-4 text-ui-sm text-muted transition hover:bg-raised hover:text-text"><SignOutIcon aria-hidden className="size-icon" />Sign out</button></div>
      </Drawer>
      <Drawer side="right" title={assist && !beside ? "Assistant" : "This page"} open={open === "aside"} onOpenChange={(on) => { show("aside")(on); if (!on) { setAssist(null); setBeside(null); } }}>{side}</Drawer>
      <Palette open={open === "palette"} onOpenChange={show("palette")} actions={actions} onNew={newPage} />
      <Player />
      {open === "capture" && <CaptureDialog onClose={() => setOpen(null)} />}
      {fresh && <NewPageDialog start={fresh} onClose={() => setFresh(null)} />}
    </div>
    </ShellContext>
  );
}
