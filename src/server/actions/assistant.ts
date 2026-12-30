"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { ownerAction } from "@/server/guard";
import { here } from "@/server/world/context";
import { createEntry } from "@/server/world/entries";
import { id } from "@/server/world/schemas";

/** Makes a page from a suggestion the owner looked over. It starts as a draft, like any page they make. */
export const acceptPage = ownerAction(async (input: { typeId: string; title: string; summary: string }) => {
  const p = z.strictObject({ typeId: id, title: z.string().trim().min(1).max(500), summary: z.string().max(4000) }).parse(input), { db, universeId } = await here();
  const entry = await createEntry(db, { universeId, ...p }); refresh(); return { id: entry.id };
});
