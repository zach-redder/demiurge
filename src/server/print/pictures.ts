import "server-only";
import sharp from "sharp";
import { readFileStream } from "@/server/storage";

export type Shot = { data: Buffer; type: "jpg" | "png"; width: number; height: number };
/** Sharp enough for a full page in print, and no larger */
const WIDEST = 1800;
/** Ready for paper: turned the right way up, in a format both PDF and Word can hold. One that can't be read is left out rather than losing the export. */
export async function readPictures(files: { id: string; path: string | null }[]): Promise<Map<string, Shot>> {
  const out = new Map<string, Shot>();
  for (const f of files) {
    if (!f.path) continue;
    try {
      const stream = await readFileStream(f.path); if (!stream) continue;
      const image = sharp(Buffer.from(await new Response(stream).arrayBuffer())).rotate().resize({ width: WIDEST, height: WIDEST, fit: "inside", withoutEnlargement: true }), clear = (await sharp(await image.clone().png().toBuffer()).stats()).isOpaque === false;
      const { data, info } = await (clear ? image.png() : image.jpeg({ quality: 85 })).toBuffer({ resolveWithObject: true });
      out.set(f.id, { data, type: clear ? "png" : "jpg", width: info.width, height: info.height });
    } catch (error) { console.error("A picture was left out of an export:", error instanceof Error ? error.name : "unknown"); }
  }
  return out;
}
