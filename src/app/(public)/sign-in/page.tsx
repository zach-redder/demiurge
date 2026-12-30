import type { Metadata } from "next";
import { Suspense } from "react";
import { Sky } from "@/components/ui/atmosphere";
import { Orrery } from "@/components/ui/orrery";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  const google = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <main className="relative isolate grid min-h-dvh items-center overflow-hidden px-4 lg:grid-cols-2 lg:px-24">
      <Sky count={260} seed={21} />
      <div className="mx-auto w-full max-w-dialog">
        <h1 className="font-display text-display font-semibold md:text-hero">Demiurge</h1>
        <p className="mt-3 font-reading text-prose text-muted">A private universe, still being made.</p>
        <Suspense><SignInForm google={google} /></Suspense>
      </div>
      <div className="max-lg:hidden"><Orrery decorative /></div>
    </main>
  );
}
