export interface WebResult {
  title: string;
  url: string;
  text: string;
}
export type WebSearch = (query: string) => Promise<WebResult[]>;

export function tavily(apiKey: string, send: typeof fetch = fetch): WebSearch {
  return async (query) => {
    const res = await send("https://api.tavily.com/search", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ query, max_results: 5, search_depth: "basic", include_answer: false }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Web search answered ${res.status}`);
    const { results } = (await res.json()) as { results?: { title?: unknown; url?: unknown; content?: unknown }[] };
    return (results ?? []).flatMap(({ title, url, content }) => {
      if (typeof url !== "string" || !/^https?:\/\//i.test(url) || !URL.canParse(url)) return [];
      return [{ title: String(title || new URL(url).hostname).slice(0, 200), url, text: String(content ?? "").slice(0, 1500) }];
    });
  };
}
