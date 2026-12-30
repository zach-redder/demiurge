"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { Doc } from "@/lib/doc";
import { ownerAction } from "@/server/guard";
import { here } from "@/server/world/context";
import * as s from "@/server/world/schemas";
import * as set from "@/server/world/settings";

export const createType = ownerAction(async (input: z.infer<typeof s.type>) => { const { db, universeId } = await here(), id = await set.addType(db, universeId, s.type.parse(input)); refresh(); return id; });
export const updateType = ownerAction(async (id: string, input: Partial<z.infer<typeof s.type>>) => { const { db } = await here(); await set.saveType(db, s.id.parse(id), s.type.partial().parse(input)); refresh(); });
export const updateTemplate = ownerAction(async (id: string, template: Doc | null) => { const { db } = await here(); await set.saveType(db, s.id.parse(id), { template: s.doc.nullable().parse(template) }); });
export const deleteType = ownerAction(async (id: string) => { const { db } = await here(), r = await set.removeType(db, s.id.parse(id)); refresh(); return r; });
export const createField = ownerAction(async (typeId: string, input: z.infer<typeof s.field>) => { const { db, universeId } = await here(), id = await set.addField(db, universeId, s.id.parse(typeId), s.field.parse(input)); refresh(); return id; });
export const updateField = ownerAction(async (id: string, input: Omit<z.infer<typeof s.field>, "kind">) => { const { db, universeId } = await here(); await set.saveField(db, universeId, s.id.parse(id), s.field.omit({ kind: true }).parse(input)); refresh(); });
export const deleteField = ownerAction(async (id: string) => { const { db } = await here(); await set.removeField(db, s.id.parse(id)); refresh(); });
export const bringBackField = ownerAction(async (id: string) => { const { db } = await here(); await set.restoreField(db, s.id.parse(id)); refresh(); });
export const reorderFields = ownerAction(async (ids: string[]) => { const { db } = await here(); await set.orderFields(db, z.array(s.id).max(500).parse(ids)); refresh(); });
export const createRelation = ownerAction(async (input: z.infer<typeof s.relation>) => { const { db, universeId } = await here(), id = await set.addRelation(db, universeId, s.relation.parse(input)); refresh(); return id; });
export const updateRelation = ownerAction(async (id: string, input: z.infer<typeof s.relation>) => { const { db } = await here(); await set.saveRelation(db, s.id.parse(id), s.relation.parse(input)); refresh(); });
export const deleteRelation = ownerAction(async (id: string) => { const { db } = await here(), r = await set.removeRelation(db, s.id.parse(id)); refresh(); return r; });
