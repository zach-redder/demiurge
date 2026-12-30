import "server-only";
import type { EntryData } from "@/components/entry/types";
import { assetOfEntry } from "./assets";
import { here, typesHere } from "./context";
import { getEntry, linksOf, tagsOf, withCurrentTitles } from "./entries";
import { flagsOf } from "./flags";
import { miniMap, placesOf } from "./map";
import { id as idSchema } from "./schemas";
import { around } from "./parts";
import { storyView } from "./story-view";

/** Everything an entry's page shows, or null when there's no such page. */
export async function entryData(id: string): Promise<EntryData | null> {
  if (!idSchema.safeParse(id).success) return null;
  const { db } = await here(), entry = await getEntry(db, id);
  if (!entry) return null;
  const type = (await typesHere()).find((t) => t.id === entry.typeId);
  const work = type?.layout === "part" ? around(db, id).then((up) => (up.length ? `/e/${up.at(-1)}/work?part=${id}` : null)) : Promise.resolve(type?.key === "piece" ? `/e/${id}/work` : null);
  const [body, links, tags, flags, asset, story, map, places, workspace] = await Promise.all([withCurrentTitles(db, entry.body), linksOf(db, id), tagsOf(db, [id]), flagsOf(db, id), assetOfEntry(db, id), storyView(db, entry.universeId, id, type?.key ?? ""), miniMap(db, entry.universeId, id), placesOf(db, id), work]);
  const { typeId, title, aliases, summary, fields, authorNotes, times, canon, accent, icon, imageId, version, pinnedAt, createdAt, updatedAt } = entry;
  return { entry: { id, typeId, title, aliases, summary, body, fields, authorNotes, times, canon, accent, icon, imageId, version, pinned: Boolean(pinnedAt), createdAt, updatedAt }, links, tags: tags.map((t) => t.name), flags, asset, story, map, places, workspace, part: type?.layout === "part" };
}
