"use client";

import { useEffect, useState } from "react";
import { call } from "@/lib/api";
import type { Brief } from "./context";

const FRESH = 20_000;
const held = new Map<string, { at: number; brief: Promise<Brief | null> }>();
/** A page's card details, fetched once and kept for a little while. */
export function getBrief(id: string) {
  const now = Date.now(), known = held.get(id);
  if (known && now - known.at < FRESH) return known.brief;
  const brief = call<Brief>(`/api/entries/${id}`).catch(() => null);
  held.set(id, { at: now, brief });
  return brief;
}
export function useBrief(id: string | null) {
  const [state, setState] = useState<{ id: string; brief: Brief | null } | null>(null);
  useEffect(() => { let on = true; if (id) void getBrief(id).then((brief) => { if (on) setState({ id, brief }); }); return () => { on = false; }; }, [id]);
  return state?.id === id ? { loading: false, brief: state?.brief ?? null } : { loading: true, brief: null };
}
