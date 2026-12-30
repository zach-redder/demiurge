import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { Shell } from "@/components/shell/shell";
import { PANELS_COOKIE, readPanels } from "@/lib/panels";
import { requireOwner } from "@/server/guard";

async function Gate({ children }: { children: ReactNode }) {
  await requireOwner();
  return <Shell panels={readPanels((await cookies()).get(PANELS_COOKIE)?.value)}>{children}</Shell>;
}

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div role="status" aria-label="Loading" className="min-h-dvh" />}><Gate>{children}</Gate></Suspense>;
}
