import { z } from "zod";
import { slots } from "@/lib/work";
import { doc, id } from "./schemas";

const title = z.string().max(500), index = z.number().int().min(0).max(100_000);

/** Everything a workspace can ask to change, besides the text and facts of a part, which save like any page. */
export const workChange = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("part.add"), id, parentId: id, type: z.string().max(80), title, index: index.optional(), body: doc.optional(), fields: z.record(id, z.union([z.string().max(50_000), z.number(), z.boolean()])).optional(), links: z.record(id, z.array(id).max(500)).optional() }),
  /** A pasted list, all in one go */ z.strictObject({ op: z.literal("parts.add"), parentId: id, type: z.string().max(80), items: z.array(z.strictObject({ id, title, summary: z.string().max(4000), fields: z.record(id, z.string().max(50_000)).optional() })).min(1).max(500) }),
  z.strictObject({ op: z.literal("part.move"), id, parentId: id, index }),
  z.strictObject({ op: z.literal("part.copy"), id, newId: id, title }),
  z.strictObject({ op: z.enum(["part.remove", "part.restore"]), id }),
  z.strictObject({ op: z.literal("pick.add"), id, sourceId: id, /** A page */ targetId: id.optional(), /** Or a file from the library */ assetId: id.optional(), slot: z.enum(slots), note: z.string().max(4000).optional(), spot: z.string().max(300).optional() }),
  z.strictObject({ op: z.literal("pick.save"), id, note: z.string().max(4000).optional(), spot: z.string().max(300).optional() }),
  z.strictObject({ op: z.literal("pick.order"), sourceId: id, slot: z.enum(slots), ids: z.array(id).max(5000) }),
  z.strictObject({ op: z.enum(["pick.remove", "pick.restore"]), id }),
]);
export type WorkChange = z.infer<typeof workChange>;
