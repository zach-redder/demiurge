"use client";

import { useToast } from "@/components/ui/toast";

/** Copies a prompt and says which pictures to send along with it. */
export function useCopyPrompt() {
  const toast = useToast();
  return async (prompt: string, pictures: number) => {
    try { await navigator.clipboard.writeText(prompt); toast({ title: "Prompt copied", description: pictures ? `Attach ${pictures === 1 ? "the approved picture" : `the ${pictures} approved pictures`} when you paste it.` : undefined }); }
    catch { toast({ title: "The prompt couldn’t be copied", description: "Your browser didn’t allow it. Select the text and copy it yourself.", error: true }); }
  };
}
