"use client";

import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { call, messageOf } from "@/lib/api";
import type { Backup, LastBackup } from "@/server/world/backup";

type Told = { backups: Backup[]; last: LastBackup | null; nightly: boolean };
const size = (n: number) => (n < 1024 ** 2 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

export function Backups() {
  const toast = useToast(), [told, setTold] = useState<Told | null>(null), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { const stop = new AbortController(); call<Told>("/api/backups", { signal: stop.signal }).then((t) => { setTold(t); setFailed(false); }, () => { if (!stop.signal.aborted) setFailed(true); }); return () => stop.abort(); }, [turn]);
  if (failed) return <ErrorState title="Your backups didn’t load" action={<Button onClick={() => setTurn((x) => x + 1)}>Try again</Button>}>Check your connection, then try again.</ErrorState>;
  if (!told) return <Skeleton className="h-list" />;
  const make = async () => {
    setBusy(true);
    try { const b = await call<Extract<LastBackup, { name: string }>>("/api/backups", { method: "POST" }); toast({ title: "Backed up", description: `${b.pages} ${b.pages === 1 ? "page" : "pages"} and ${b.files} ${b.files === 1 ? "file" : "files"}, read back to be sure.` }); }
    catch (e) { toast({ title: "The backup failed", description: messageOf(e), error: true }); } finally { setBusy(false); setTurn((x) => x + 1); }
  };
  return (
    <div className="grid max-w-measure gap-6">
      <div className="grid gap-2 text-ui-sm"><p>A backup is one zip with everything: every page, link, version, picture and sound, and the trash.</p>
        <p className="text-muted">{told.nightly ? "One is made every night. " : "On this computer they’re made only when you ask. "}The newest 30 are kept. Download one now and then, so a copy also lives somewhere else.</p></div>
      {told.last && "error" in told.last && <p role="alert" data-accent="ember" className="rounded-card border border-accent-line bg-accent-soft px-4 py-3 text-ui-sm">The last backup, <When date={new Date(told.last.at)} />, failed: {told.last.error}</p>}
      <Button look="primary" loading={busy} onClick={() => void make()} className="justify-self-start">Back up now</Button>
      {told.backups.length ? (
        <ul aria-label="Backups" className="rounded-card border bg-panel shadow-lit">
          {told.backups.map((b) => <li key={b.name} className="flex items-center gap-3 border-b px-4 py-1 text-ui-sm last:border-b-0"><span className="grow py-2"><When date={new Date(b.at)} exact /></span><span className="tabular-nums text-muted">{size(b.size)}</span>
            <a href={`/api/backups/${b.name}`} download aria-label={`Download the backup from ${new Date(b.at).toLocaleString()}`} className="grid size-control place-items-center rounded-control text-muted transition hover:bg-raised hover:text-text max-md:size-touch"><DownloadSimpleIcon aria-hidden className="size-icon" /></a></li>)}
        </ul>
      ) : <p className="text-ui-sm text-muted">No backups yet.</p>}
    </div>
  );
}
