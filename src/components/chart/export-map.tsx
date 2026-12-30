"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { messageOf } from "@/lib/api";
import type { Point } from "@/lib/chart";

const sizes = [2048, 4096, 8192];
export function ExportMap({ svg, size, title, onClose }: { svg: SVGSVGElement | null; size: Point; title: string; onClose: () => void }) {
  const [what, setWhat] = useState("4096"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const go = async () => { if (!svg) return; setBusy(true); setError(""); try { await (await import("./take-out")).takeOut(svg, size, title, what === "svg" ? "svg" : "png", Number(what) || undefined); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  const across = (n: number) => { const k = n / Math.max(...size); return `${Math.round(size[0] * k).toLocaleString()} × ${Math.round(size[1] * k).toLocaleString()} pixels`; };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Export the map" description="Hidden layers stay out of the file." footer={<Button look="primary" loading={busy} onClick={() => void go()}>Export</Button>}>
      <RadioGroup label="File" value={what} onValueChange={setWhat} options={[...sizes.map((n) => ({ value: String(n), label: `PNG, ${across(n)}` })), { value: "svg", label: "SVG, sharp at any size" }]} />
      {error && <p role="alert" className="mt-4 text-ui-sm text-danger">{error}</p>}
    </Dialog>
  );
}
