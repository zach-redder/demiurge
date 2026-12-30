import type { ViewFilters } from "./world";

/** Reads the server's own message out of a failed answer. */
export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch(url, init); } catch (e) { if (init?.signal?.aborted) throw e; throw new Error("The site can’t be reached. Check your connection and try again."); }
  if (r.ok) return r.json() as Promise<T>;
  const body = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
  throw new Error(body?.error?.message ?? "Something went wrong. Try again.");
}
export function toParams(f: ViewFilters & { limit?: number; offset?: number }) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== "") p.append(k, String(x));
  return p;
}
export type Uploaded = { id: string; entryId: string; kind: "image" | "audio"; width: number | null; height: number | null };
export function upload(file: File) { const form = new FormData(); form.append("file", file); return call<Uploaded>("/api/files", { method: "POST", body: form }); }
export const fileUrl = (id: string) => `/api/files/${id}`;
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
