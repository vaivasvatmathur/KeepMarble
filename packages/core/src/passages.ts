export interface Readable {
  id: string;
  title: string;
  text: string;
}
export interface Passage {
  noteId: string;
  title: string;
  text: string;
  score: number;
}

const common = new Set(
  "a an and any are as at be been but by can could did do does for from get had has have how i if in is it its me my need no not of on or our should so some than that the their them then there these they this to up us was we were what when where which who why will with would you your about tell find".split(" "),
);
/** Rough word stems, so "brakes" finds "brake" and "baking" finds "bake". */
const stem = (w: string) => w.replace(/(?:'s|ies|ing|es|ed|s|e|y)$/u, (end) => (w.length - end.length >= 3 ? "" : end));
const words = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+(?:'s)?/gu) ?? []).filter((w) => !common.has(w)).map(stem);

/** Splits on line and sentence ends, and joins short pieces up to about 60 words. */
function pieces(text: string): string[] {
  const out: string[] = [];
  let now = "";
  for (const part of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (now && now.split(/\s+/).length + part.split(/\s+/).length > 60) {
      out.push(now);
      now = "";
    }
    now = now ? `${now} ${part}` : part;
  }
  if (now.trim()) out.push(now.trim());
  return out.length ? out : [""];
}

/** Share of the question's weight a passage must hold. Below it, the notes do not cover it. */
const THRESHOLD = 0.4;

/** Finds the passages that best match a question. Rare words count for more. No AI. */
export function findPassages(notes: readonly Readable[], question: string, limit = 5): Passage[] {
  const asked = [...new Set(words(question))];
  if (!asked.length) return [];
  const all = notes.flatMap((n) => {
    const title = new Set(words(n.title));
    return pieces(n.text).map((text) => ({ noteId: n.id, title: n.title, text, title_: title, body: new Set(words(text)) }));
  });
  const weight = new Map(
    asked.map((w) => {
      const seen = new Set(all.filter((p) => p.title_.has(w) || p.body.has(w)).map((p) => p.noteId)).size;
      return [w, Math.log(1 + (notes.length + 1) / (seen + 0.5))];
    }),
  );
  const total = [...weight.values()].reduce((a, b) => a + b, 0);
  const best = new Map<string, Passage>();
  for (const { title_, body, ...p } of all) {
    let score = 0;
    for (const [w, v] of weight) if (title_.has(w) || body.has(w)) score += v * (title_.has(w) ? 1.1 : 1);
    score /= total;
    if (score >= THRESHOLD && score > (best.get(p.noteId)?.score ?? 0)) best.set(p.noteId, { ...p, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.noteId.localeCompare(b.noteId)).slice(0, limit);
}
