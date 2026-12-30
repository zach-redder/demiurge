"use client";

import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, RadioGroup } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { download, messageOf } from "@/lib/api";

type Format = "pdf" | "docx" | "md";
/** Takes a page or a piece out of the site as a file. */
export function ExportDialog({ open, onOpenChange, id, what, choices, secrets, before, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; id: string; what: "page" | "work" | "brief"; /** Which part of the piece, where there's a choice. The first is what's open now */ choices?: { value: string; label: string }[];
  /** Has facts that may be secret */ secrets?: boolean; /** Saves what's still being typed */ before?: () => Promise<unknown>; children?: ReactNode;
}) {
  const [format, setFormat] = useState<Format>("pdf"), [size, setSize] = useState("letter"), [chosen, setChosen] = useState<string | null>(null), [bare, setBare] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const part = choices?.find((c) => c.value === chosen)?.value ?? choices?.[0]?.value;
  const go = async () => {
    setBusy(true); setError("");
    try { await before?.(); await download(`/api/print/${id}?${new URLSearchParams({ what, format, size, ...(part && part !== "all" ? { part } : {}), ...(bare && secrets ? { secrets: "1" } : {}) })}`); onOpenChange(false); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Export" footer={<><Button look="quiet" onClick={() => onOpenChange(false)}>Cancel</Button><Button look="primary" loading={busy} onClick={() => void go()}><DownloadSimpleIcon aria-hidden className="size-4" />Export</Button></>}>
      <div className="mt-4 grid gap-6">
        <RadioGroup label="Format" value={format} onValueChange={(v) => setFormat(v as Format)} options={[{ value: "pdf", label: "PDF" }, { value: "docx", label: "Word" }, { value: "md", label: "Markdown" }]} className="flex flex-wrap gap-6" />
        {choices && choices.length > 1 && <Select aria-label="What to export" value={part} onValueChange={setChosen} options={choices} />}
        {format !== "md" && <Select aria-label="Paper size" value={size} onValueChange={setSize} options={[{ value: "letter", label: "US Letter paper" }, { value: "a4", label: "A4 paper" }]} />}
        {children}
        {secrets && <Checkbox label="Include secret facts" checked={bare} onCheckedChange={(on) => setBare(on === true)} />}
        {error && <p role="alert" className="text-ui-sm text-danger">{error}</p>}
      </div>
    </Dialog>
  );
}
