import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { FOLLOW_UPS } from "./prompt";
import type { Provider } from "./router";
import type { WebSearch } from "./web";

const roomy = { requestsPerMinute: 1e6, requestsPerDay: 1e6, tokensPerMinute: 1e9, tokensPerDay: 1e9 };

/** Sends these pieces, or throws. `onPrompt` sees every word that would leave the server. */
export function scripted(id: string, reply: (prompt: string) => string[] | Error, onPrompt?: (prompt: string) => void): Provider {
  return {
    id, limits: roomy,
    model: new MockLanguageModelV4({
      doStream: async ({ prompt }) => {
        const text = JSON.stringify(prompt);
        onPrompt?.(text);
        const last = prompt.at(-1)!;
        const asked = Array.isArray(last.content) ? last.content.map((p) => ("text" in p ? p.text : "")).join("") : last.content;
        const pieces = reply(asked);
        if (pieces instanceof Error) throw pieces;
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: "text-start" as const, id: "1" },
              ...pieces.map((delta) => ({ type: "text-delta" as const, id: "1", delta })),
              { type: "text-end" as const, id: "1" },
              { type: "finish" as const, finishReason: { unified: "stop" as const, raw: undefined }, usage: {
                inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 50, text: 50, reasoning: undefined } } },
            ],
          }),
        };
      },
    }),
  };
}

/** Repeats the first source and cites it. It writes nothing of its own, and adds one false citation to be removed. */
export const fakeProvider = (onPrompt?: (prompt: string) => void) =>
  scripted("fake", (prompt) => {
    const first = /<source number="1">\n(.*)\n([\s\S]*?)\n<\/source>/.exec(prompt);
    const words = `${first?.[2] || first?.[1] || "Nothing"} [1] [99]\n${FOLLOW_UPS}\nWhat else did I save?\nWhen was this?\nWhy did I keep it?`;
    return words.match(/\S+\s*/g) ?? [];
  }, onPrompt);

export const fakeWebSearch: WebSearch = async (query) => [
  { title: `Sample page about ${query}`, url: "https://example.com/sample", text: `This is a sample web result for ${query}.` },
];
