/** Stands in for Claude's API on this computer, so tests can see what is sent and decide what comes back. It costs nothing and knows nothing. */
import { createServer } from "node:http";

const textOf = (c) => (typeof c === "string" ? c : (c ?? []).map((b) => b.text ?? (typeof b.content === "string" ? b.content : "")).join("\n"));
/** The parts of a request a test cares about. */
export const read = (body) => ({ body, model: body.model, system: textOf(body.system), last: textOf(body.messages.at(-1).content), all: body.messages.map((m) => textOf(m.content)).join("\n"), turns: body.messages.length, shaped: Boolean(body.output_config?.format) });

/** What the browser tests get: mistakes the tests planted, found by simple rules. */
export function planted(r) {
  const text = /<(?:text|scene)[^>]*>\n([\s\S]*?)\n<\/(?:text|scene)>/.exec(r.last)?.[1] ?? "", ref = /\[\[([0-9a-f]{8})\]\]/.exec(r.last)?.[1] ?? /id="([0-9a-f]{8})"/.exec(r.last)?.[1];
  if (r.system.startsWith("You proofread")) return { notes: text.split("\n").flatMap((l) => { const [, n, line] = /^\[(\d+)\] (.*)$/.exec(l) ?? []; return line?.includes("teh ") ? [{ paragraph: Number(n), quote: "teh", suggestion: "the", message: "A slip of the keys." }] : []; }) };
  if (r.system.startsWith("You keep the continuity")) return { summary: "Something happens.", facts: ["The bridge is out."], learns: [], introduces: [], changes: [] };
  if (r.system.startsWith("You are the author's own editor")) {
    const page = /<page id="([0-9a-f]{8})"/.exec(r.last)?.[1], notes = [];
    if (r.last.includes("two moons")) notes.push({ kind: "contradiction", place: "text", quote: "two moons", message: "This world has one moon on its own page.", suggestion: "one moon", pages: page ? [page] : [] });
    if (r.last.includes("very very")) notes.push({ kind: "cut", place: "text", quote: "very very ", message: "The sentence is stronger without it.", suggestion: "", pages: [] });
    return { overall: "It moves well. Look at the sky first.", notes };
  }
  if (r.system.startsWith("You help an author find")) return { ideas: [{ title: "The quiet one", question: "What would they give up to stay?", because: "Nobody has asked yet.", pages: ref ? [ref] : [] }] };
  if (r.system.startsWith("You help an author keep")) return { pages: [{ name: "Ossery Gate", type: "Term", summary: "A gate somebody named.", quote: "Ossery Gate" }] };
  if (r.system.startsWith("You suggest names")) return { names: [{ name: "Velloran", why: "The same soft ending." }] };
  if (r.system.startsWith("You describe a page")) return { prompt: "A low sun over a still harbor." };
  // Looks up the last name in the question, then answers from the first page that came back.
  const found = Array.isArray(r.body.messages.at(-1).content) && r.body.messages.at(-1).content.some((b) => b.type === "tool_result");
  if (!found && r.body.tool_choice?.type !== "none") return { tool: "search_pages", input: { words: /([A-Z]\w+)\W*$/.exec(r.last)?.[1] ?? "nothing" } };
  if (!ref) return "The world doesn’t say.";
  return `Your notes answer that on this page [[${ref}]].`;
}

export async function startClaude({ port = 0, answer = planted } = {}) {
  const requests = [], state = { answer, status: 0, stop: null, usage: {}, delay: 0 };
  const server = createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    if (state.status) { res.writeHead(state.status, { "content-type": "application/json", "x-should-retry": "false" }); return res.end(JSON.stringify({ type: "error", error: { type: state.status === 401 ? "authentication_error" : "api_error", message: "stand-in: PRIVATE TEXT" } })); }
    const r = read(JSON.parse(raw)); requests.push({ ...r, headers: req.headers });
    const out = await state.answer(r), send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    if (state.delay) await new Promise((ok) => setTimeout(ok, state.delay));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const usage = { input_tokens: 1000, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...state.usage };
    send("message_start", { message: { id: `msg_${requests.length}`, type: "message", role: "assistant", model: r.model, content: [], stop_reason: null, stop_sequence: null, usage } });
    if (out?.tool) {
      send("content_block_start", { index: 0, content_block: { type: "tool_use", id: `toolu_${requests.length}`, name: out.tool, input: {} } });
      send("content_block_delta", { index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(out.input) } });
    } else {
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      const text = typeof out === "string" ? out : JSON.stringify(out);
      for (let i = 0; i < text.length; i += 40) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: text.slice(i, i + 40) } });
    }
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: state.stop ?? (out?.tool ? "tool_use" : "end_turn"), stop_sequence: null }, usage: { ...usage, output_tokens: 100 } });
    send("message_stop", {}); res.end();
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, state, close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
if (process.argv[1]?.replaceAll("\\", "/").endsWith("tests/helpers/claude.mjs")) { const s = await startClaude({ port: Number(process.argv[2] ?? 4402) }); console.log(`Stand-in for Claude at ${s.url}`); }
