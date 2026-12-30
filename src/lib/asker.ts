import type { AnswerEvent } from "./assistant";

export type Answered = { id: string; question: string; answer: string; pages: Record<string, { id: string; title: string }>; steps: string[]; cost: number | null; error: string | null; running: boolean };
/** A conversation with the world. It lives above the pages, so going to look at one doesn't lose it. */
export class Asker {
  state: Answered[] = [];
  private heard = new Set<() => void>(); private stopper: AbortController | null = null;
  constructor(private get: (url: string, init?: RequestInit) => Promise<Response>, private after: () => void = () => {}) {}
  subscribe = (fn: () => void) => { this.heard.add(fn); return () => { this.heard.delete(fn); }; };
  snapshot = () => this.state;
  private change(id: string, f: (a: Answered) => Answered) { this.state = this.state.map((a) => (a.id === id ? f(a) : a)); this.heard.forEach((h) => h()); }
  get running() { return this.state.some((a) => a.running); }
  clear() { this.stop(); this.state = []; this.heard.forEach((h) => h()); }
  stop() { this.stopper?.abort(); }

  ask(question: string, pageId?: string) {
    const history = this.state.filter((a) => a.answer && !a.error && !a.running).slice(-6).map((a) => ({ question: a.question.slice(0, 4000), answer: a.answer.slice(0, 40_000) }));
    return this.send("ask", question, { question, history, ...(pageId ? { pageId } : {}) });
  }
  summary(pageId: string, title: string) { return this.send("summary", `${title}, so far`, { id: pageId }); }

  private async send(job: string, question: string, body: unknown) {
    if (this.running) return;
    const id = crypto.randomUUID(), stop = (this.stopper = new AbortController());
    this.state = [...this.state, { id, question, answer: "", pages: {}, steps: [], cost: null, error: null, running: true }]; this.heard.forEach((h) => h());
    try {
      const r = await this.get(`/api/assistant/${job}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: stop.signal });
      if (!r.ok || !r.body) throw new Error(((await r.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "Something went wrong. Try again.");
      let rest = "", whole = false; const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read(); rest += value ?? ""; const lines = rest.split("\n"); rest = done ? "" : lines.pop()!;
        for (const l of lines) if (l.trim()) { const e = JSON.parse(l) as AnswerEvent; whole ||= e.type === "done" || e.type === "error"; this.change(id, (a) => this.hear(a, e)); }
        if (done) break;
      }
      if (!whole) throw new Error("The answer was cut off. Try again.");
    } catch (e) { this.change(id, (a) => ({ ...a, error: stop.signal.aborted ? "Stopped." : e instanceof TypeError ? "The site can’t be reached. Check your connection and try again." : e instanceof Error ? e.message : "Something went wrong. Try again." })); }
    finally { this.stopper = null; this.change(id, (a) => ({ ...a, running: false })); this.after(); }
  }
  private hear(a: Answered, e: AnswerEvent): Answered {
    switch (e.type) {
      case "text": return { ...a, answer: a.answer + e.text };
      case "step": return { ...a, steps: [...a.steps, e.text] };
      case "page": return { ...a, pages: { ...a.pages, [e.ref]: { id: e.id, title: e.title } } };
      case "done": return { ...a, cost: e.cost };
      case "error": return { ...a, error: e.message };
    }
  }
}
