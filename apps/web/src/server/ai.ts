import "server-only";
import { providersFrom, Router, tavily, type WebSearch } from "@keepmarble/ai";
import { fakeProvider, fakeWebSearch } from "@keepmarble/ai/fake";
import { serverEnv } from "./env";

const fake = serverEnv.AI_FAKE === "on";
/** One per process, so its counts last between requests. */
export const router = new Router(fake ? [fakeProvider()] : providersFrom(serverEnv));
export const searchWeb: WebSearch | null = fake ? fakeWebSearch : serverEnv.TAVILY_API_KEY ? tavily(serverEnv.TAVILY_API_KEY) : null;

/** Sends one JSON object a line, so the page can show an answer as it is written. */
export function streamLines(produce: () => AsyncGenerator<object>): Response {
  const encoder = new TextEncoder();
  const lines = produce();
  return new Response(
    new ReadableStream({
      async pull(controller) {
        try {
          const { done, value } = await lines.next();
          if (done) controller.close();
          else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
        } catch (error) {
          console.error("The answer stopped", (error as Error).name);
          controller.enqueue(encoder.encode(`${JSON.stringify({ type: "failed" })}\n`));
          controller.close();
        }
      },
      cancel: () => void lines.return(undefined),
    }),
    { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } },
  );
}
