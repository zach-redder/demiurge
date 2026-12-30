import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { readFileStream } from "@/server/storage";
import { assetFile } from "@/server/world/assets";

const missing = () => Response.json({ error: { code: "NOT_FOUND", message: "That file doesn't exist.", status: 404 } }, { status: 404 });

/** The only way a file leaves its private store. The address holds an id, never a path. */
export const GET = ownerRoute(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const asset = await assetFile(getDb(), (await params).id);
  if (!asset) return missing();
  const etag = `"${asset.id}"`;
  const headers: Record<string, string> = {
    etag, "cache-control": "private, max-age=31536000, immutable", "content-type": asset.mime, "accept-ranges": "bytes",
    "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  // Audio players ask for ranges so you can skip through a track.
  const wanted = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  const start = wanted ? Number(wanted[1]) : 0, end = Math.min(wanted?.[2] ? Number(wanted[2]) : asset.size - 1, asset.size - 1);
  if (wanted && start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${asset.size}` } });
  const stream = await readFileStream(asset.path, wanted ? { start, end } : undefined);
  if (!stream) return missing();
  headers["content-length"] = String(end - start + 1);
  if (wanted) headers["content-range"] = `bytes ${start}-${end}/${asset.size}`;
  return new Response(stream, { status: wanted ? 206 : 200, headers });
});
