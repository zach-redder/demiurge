import { get } from "@vercel/blob";
import { ownerRoute } from "@/server/guard";

const missing = () => Response.json({ error: { code: "NOT_FOUND", message: "That file doesn't exist.", status: 404 } }, { status: 404 });

/** Files live in a private store and only ever leave through here. */
export const GET = ownerRoute(async (request, { params }: { params: Promise<{ path: string[] }> }) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return missing();
  const file = await get((await params).path.join("/"), { access: "private", ifNoneMatch: request.headers.get("if-none-match") ?? undefined });
  if (!file) return missing();
  const headers = { etag: file.blob.etag, "cache-control": "private, no-cache", "x-content-type-options": "nosniff" };
  if (file.statusCode === 304) return new Response(null, { status: 304, headers });
  return new Response(file.stream, {
    headers: { ...headers, "content-type": file.blob.contentType, "content-security-policy": "default-src 'none'; sandbox" },
  });
});
