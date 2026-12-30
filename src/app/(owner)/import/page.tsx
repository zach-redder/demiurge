import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { ImportTool } from "@/components/world/import-tool";
import { ToolPage } from "@/components/world/tool-page";
import { here } from "@/server/world/context";
import { listImports } from "@/server/world/import";

export const metadata: Metadata = { title: "Import and export" };
async function Imports() { const { db, universeId } = await here(); return <ImportTool past={await listImports(db, universeId)} />; }
export default function ImportPage() {
  return (
    <ToolPage href="/import">
      <div className="grid gap-12">
        <Imports />
        <section aria-labelledby="export" className="max-w-measure border-t pt-8">
          <h2 id="export" className="font-display text-section font-semibold">Export everything</h2>
          <p className="mt-2 text-ui text-muted">One zip with a Markdown file for each page, every table as JSON, and every file you uploaded. You can read it without this site.</p>
          <Button asChild className="mt-4"><a href="/api/export" download><DownloadSimpleIcon aria-hidden className="size-4" />Download the export</a></Button>
        </section>
      </div>
    </ToolPage>
  );
}
