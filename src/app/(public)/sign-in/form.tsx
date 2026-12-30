"use client";

import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/inputs";
import { authClient } from "@/lib/auth-client";

const linkProblems = new Set(["INVALID_TOKEN", "EXPIRED_TOKEN", "ATTEMPTS_EXCEEDED"]);

export function SignInForm({ google }: { google: boolean }) {
  const failed = useSearchParams().get("error");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState(
    failed ? (linkProblems.has(failed) ? "That link has expired or was already used. Ask for a new one." : "That didn’t sign you in. This site is private.") : undefined,
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setState("sending");
    setProblem(undefined);
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: "/", errorCallbackURL: "/sign-in" });
    if (!error) return setState("sent");
    setState("idle");
    setProblem(error.status === 429 ? "Too many tries. Wait a minute, then ask again." : error.status === 400 ? "Enter a full email address, such as you@example.com." : "The server didn’t answer. Check your connection and try again.");
  }

  if (state === "sent") {
    return (
      <div role="status" className="mt-12">
        <p className="text-ui font-medium">Check your email</p>
        <p className="mt-1 text-ui-sm text-muted">If that address belongs to the owner, a sign-in link is on its way. It works once, for 10 minutes.</p>
        <Button className="mt-6" onClick={() => setState("idle")}>Use another address</Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="mt-12 grid gap-4">
      <Field label="Email" error={problem}>{(c) => <Input {...c} name="email" type="email" autoComplete="email" required />}</Field>
      <Button type="submit" look="primary" loading={state === "sending"}>Email me a link</Button>
      {google && <Button onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/sign-in" })}>Continue with Google</Button>}
    </form>
  );
}
