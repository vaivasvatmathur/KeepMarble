export interface NoteSource { number: number; noteId: string; title: string; text: string }
export interface WebSource { number: number; url: string; title: string; text: string }
export type Outcome = "answered" | "not_covered" | "no_model" | "cut_off" | "limit" | "no_search" | "failed" | "busy"
  /** Found on this device only, such as a note that has not synced yet. */
  | "matched";
export interface Part<S> {
  text: string;
  sources: S[];
  cited: number[];
  followUps: string[];
  /** null while it is still being written. */
  outcome: Outcome | null;
  messageId: string | null;
  chatId: string | null;
}
export const emptyPart = { text: "", sources: [], cited: [], followUps: [], outcome: null, messageId: null, chatId: null };

type Line<S> = { type: "sources"; sources: S[] } | { type: "text"; text: string } | { type: "failed" } | ({ type: "end" } & Omit<Partial<Part<S>>, "text" | "sources">);
export function addLine<S>(part: Part<S>, line: Line<S>): Part<S> {
  if (line.type === "text") return { ...part, text: part.text + line.text };
  if (line.type === "sources") return { ...part, sources: line.sources };
  if (line.type === "failed") return { ...part, outcome: "failed" };
  return { ...part, ...line };
}

/** Reads the reply line by line. A lost connection ends as "failed". */
export async function readPart<S>(url: string, body: object, show: (part: Part<S>) => void): Promise<Part<S>> {
  let part: Part<S> = emptyPart;
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 429) part = { ...part, outcome: "busy" };
    if (!res.ok || !res.body) throw new Error(`${url} answered ${res.status}`);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ; ) {
      const { done, value } = await reader.read();
      const lines = (rest + (value ?? "")).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) if (line) part = addLine(part, JSON.parse(line) as Line<S>);
      show(part);
      if (done) break;
    }
  } catch (error) {
    console.warn("The answer did not arrive", error);
  }
  if (!part.outcome) part = { ...part, outcome: "failed" };
  show(part);
  return part;
}
