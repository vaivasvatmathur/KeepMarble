import { APICallError, streamText } from "ai";
import { buildPrompt, countTokens, MAX_ANSWER_TOKENS, type Source } from "./prompt";
import { Reader } from "./reader";
import { retryAfter, type Router } from "./router";

export type AnswerEvent =
  | { type: "text"; text: string }
  | {
      type: "end";
      /** answered; not_covered: the model found no answer; no_model: none was free; cut_off: it stopped midway. */
      outcome: "answered" | "not_covered" | "no_model" | "cut_off";
      cited: number[];
      followUps: string[];
      provider: string | null;
    };

export interface AnswerRequest {
  router: Router;
  question: string;
  sources: readonly Source[];
  kind: "notes" | "web";
  signal?: AbortSignal;
}

/** Tries each open provider until one starts to answer. Once words are shown, it never switches. */
export async function* answer({ router, question, sources, kind, signal }: AnswerRequest): AsyncGenerator<AnswerEvent> {
  const { instructions, prompt } = buildPrompt(question, sources, kind);
  const expected = countTokens(instructions + prompt) + MAX_ANSWER_TOKENS;
  for (const provider of router.open(expected)) {
    const reader = new Reader(new Set(sources.map((s) => s.number)));
    const settle = router.begin(provider.id, expected);
    let shown = false;
    const end = (outcome: "answered" | "not_covered" | "cut_off"): AnswerEvent => ({
      type: "end", outcome, cited: [...reader.cited].sort((a, b) => a - b), followUps: reader.followUps, provider: provider.id,
    });
    try {
      const result = streamText({
        model: provider.model, instructions, prompt, maxOutputTokens: MAX_ANSWER_TOKENS, temperature: 0.2,
        // The router is the retry. It moves on instead of waiting.
        maxRetries: 0,
        ...(signal ? { abortSignal: signal } : {}),
        onError: () => {},
      });
      for await (const part of result.stream) {
        if (part.type === "error") throw part.error;
        if (part.type === "abort") return;
        if (part.type !== "text-delta") continue;
        const text = reader.push(part.text);
        if (!text) continue;
        shown = true;
        yield { type: "text", text };
      }
      const rest = reader.finish();
      if (rest) yield { type: "text", text: rest };
      settle((await result.usage).totalTokens);
      yield end(reader.notCovered ? "not_covered" : "answered");
      return;
    } catch (error) {
      if (signal?.aborted) return;
      if (APICallError.isInstance(error) && error.statusCode === 429) {
        router.close(provider.id, retryAfter(error.responseHeaders, Date.now()));
      }
      // The status only: a provider's message can repeat the prompt, which holds note text.
      console.warn("AI provider failed", provider.id, APICallError.isInstance(error) ? error.statusCode : (error as Error)?.name);
      if (shown) {
        const rest = reader.finish();
        if (rest) yield { type: "text", text: rest };
        yield end("cut_off");
        return;
      }
    }
  }
  yield { type: "end", outcome: "no_model", cited: [], followUps: [], provider: null };
}
