import { lookup as dnsLookup } from "node:dns/promises";
import { Agent, request, type Dispatcher } from "undici";
import { isPublicAddress } from "./safe-address";

export const limits = { redirects: 3, bytes: 2 * 1024 * 1024, ms: 8000 } as const;

export type FetchFailure =
  | "bad_url"
  | "blocked_address"
  | "too_many_redirects"
  | "too_large"
  | "timeout"
  | "not_html"
  | "http_error"
  | "unreachable";

export class FetchPageError extends Error {
  constructor(readonly reason: FetchFailure) {
    super(reason);
    this.name = "FetchPageError";
  }
}

export interface Resolver {
  (hostname: string): Promise<{ address: string; family: number }[]>;
}

export interface FetchPageOptions {
  resolve?: Resolver;
  isAllowed?: (address: string) => boolean;
  /** Tests only: ports besides 80 and 443. */
  extraPorts?: readonly number[];
  ms?: number;
  /** What to accept. A web page by default. */
  type?: RegExp;
}

const systemResolve: Resolver = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

function checkUrl(raw: string | URL, extraPorts: readonly number[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchPageError("bad_url");
  }
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  const okPort = port === 80 || port === 443 || extraPorts.includes(port);
  if (!["http:", "https:"].includes(url.protocol) || !okPort || url.username || url.password) {
    throw new FetchPageError("bad_url");
  }
  return url;
}

function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(new FetchPageError("timeout"));
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

async function readLimited(body: Dispatcher.ResponseData["body"]): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of body as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > limits.bytes) throw new FetchPageError("too_large");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/**
 * Fetches a page a person saved. Security boundary: the address is checked, and the
 * connection goes to that checked address, so a second DNS answer cannot redirect it.
 * Each redirect starts the checks again. Page scripts never run.
 */
export async function fetchPage(
  raw: string,
  options: FetchPageOptions = {},
): Promise<{ url: string; html: string }> {
  const resolve = options.resolve ?? systemResolve;
  const isAllowed = options.isAllowed ?? isPublicAddress;
  const signal = AbortSignal.timeout(options.ms ?? limits.ms);
  let url = checkUrl(raw, options.extraPorts ?? []);

  for (let hop = 0; hop <= limits.redirects; hop++) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const answers = await withDeadline(
      resolve(host).catch(() => {
        throw new FetchPageError("unreachable");
      }),
      signal,
    );
    const target = answers[0];
    if (!target) throw new FetchPageError("unreachable");
    // One bad answer is enough to refuse: a mixed reply is a known trick.
    if (!answers.every((a) => isAllowed(a.address))) throw new FetchPageError("blocked_address");

    const agent = new Agent({
      connect: {
        lookup: (_host, opts, done) =>
          opts.all ? done(null, [target]) : done(null, target.address, target.family),
      },
      maxResponseSize: limits.bytes,
    });
    try {
      const res = await request(url, {
        dispatcher: agent,
        signal,
        headers: { accept: options.type ? "*/*" : "text/html,application/xhtml+xml", "user-agent": "LinkPreview/1.0" },
      });
      const location = res.headers.location;
      if (res.statusCode >= 300 && res.statusCode < 400 && typeof location === "string") {
        res.body.on("error", () => undefined).destroy();
        url = checkUrl(URL.canParse(location, url) ? new URL(location, url) : location, options.extraPorts ?? []);
        continue;
      }
      if (res.statusCode !== 200) throw new FetchPageError("http_error");
      const type = String(res.headers["content-type"] ?? "");
      if (!(options.type ?? /^(text\/html|application\/xhtml\+xml)\b/i).test(type)) throw new FetchPageError("not_html");
      if (Number(res.headers["content-length"] ?? 0) > limits.bytes) throw new FetchPageError("too_large");
      const body = await readLimited(res.body);
      const charset = /charset="?([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
      let decoder: TextDecoder;
      try {
        decoder = new TextDecoder(charset);
      } catch {
        decoder = new TextDecoder();
      }
      return { url: url.href, html: decoder.decode(body) };
    } catch (error) {
      if (error instanceof FetchPageError) throw error;
      if (signal.aborted) throw new FetchPageError("timeout");
      const code = (error as { code?: string }).code;
      throw new FetchPageError(code === "UND_ERR_RES_EXCEEDED_MAX_SIZE" ? "too_large" : "unreachable");
    } finally {
      await agent.destroy();
    }
  }
  throw new FetchPageError("too_many_redirects");
}
