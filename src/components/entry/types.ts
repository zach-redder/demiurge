import type { Times } from "@/lib/calendar";
import type { Drawing } from "@/lib/chart";
import type { Doc } from "@/lib/doc";
import type { LookData } from "@/lib/prompt";
import type { Cover } from "@/lib/tint";
import type { Canon } from "@/lib/world";
import type { AssetDetails } from "@/server/world/assets";
import type { EntryLink } from "@/server/world/entries";
import type { Flag } from "@/server/world/flags";
import type { Shot } from "@/server/world/gallery";
import type { MiniMap } from "@/server/world/map";
import type { LanguageView } from "@/server/world/language";
import type { PeopleView } from "@/server/world/people";
import type { PlaceView } from "@/server/world/places";
import type { StoryView } from "@/server/world/story-view";

export type EntryData = {
  entry: { id: string; typeId: string; title: string; aliases: string[]; summary: string; body: Doc | null; fields: Record<string, unknown>; authorNotes: string; times: Times; canon: Canon; accent: string | null; icon: string | null; imageId: string | null; cover: Cover | null; /** For 2D maps */ drawing?: Drawing; /** For idea boards: how much is on it */ onBoard?: number; version: number; pinned: boolean; createdAt: Date; updatedAt: Date };
  links: EntryLink[]; tags: string[]; flags: Flag[]; asset: AssetDetails | null; story: StoryView | null;
  /** Its surroundings on the map, and the objects there that stand for it */ map: MiniMap | null; places: string[];
  /** For places: what the rest of the world says about it */ place: PlaceView | null; /** For languages */ language: LanguageView | null; /** For characters and houses */ people: PeopleView | null; /** Pictures of it; null for pages without a gallery */ gallery: Shot[] | null;
  /** How it should be drawn, for pages that can be */ look: LookData | null;
  /** Whether it opens as an idea board */ board: boolean;
  /** Where it’s written, for pieces and their parts */ workspace: string | null; part: boolean;
};
