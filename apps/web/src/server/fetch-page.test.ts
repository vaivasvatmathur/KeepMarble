import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchPage, limits, type FetchPageOptions } from "./fetch-page";
import { isPublicAddress } from "./safe-address";

const blocked = [
  "0.0.0.0", "10.0.0.1", "100.64.0.1", "127.0.0.1", "127.9.9.9", "169.254.169.254", "172.16.0.1",
  "172.31.255.255", "192.0.0.1", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.1",
  "203.0.113.1", "224.0.0.1", "240.0.0.1", "255.255.255.255", "168.63.129.16", "100.100.100.200",
  "::", "::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:10.0.0.1", "64:ff9b::7f00:1",
  "fc00::1", "fd00:ec2::254", "fe80::1", "ff02::1", "2001:db8::1", "2002:7f00:1::", "2001::1",
  "::127.0.0.1", "", "example.com",
];
const allowed = ["8.8.8.8", "1.1.1.1", "93.184.215.14", "172.32.0.1", "2606:4700:4700::1111", "2a00:1450:4001::1"];

describe("isPublicAddress", () => {
  it.each(blocked)("refuses %s", (a) => expect(isPublicAddress(a)).toBe(false));
  it.each(allowed)("accepts %s", (a) => expect(isPublicAddress(a)).toBe(true));
});

describe("fetchPage with real address rules", () => {
  it.each([
    "ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "not a url",
    "http://example.com:8080/", "http://example.com:22/", "http://user:pass@example.com/",
  ])("refuses the URL %s", (u) => expect(fetchPage(u)).rejects.toMatchObject({ reason: "bad_url" }));

  // The last six are other spellings of loopback that URL parsing or DNS normalises.
  it.each([
    "http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "http://10.0.0.5/",
    "http://[::ffff:127.0.0.1]/", "http://[fd00:ec2::254]/", "http://localhost/", "http://2130706433/",
    "http://0x7f.1/", "http://0177.0.0.1/", "http://127.1/", "http://0/",
  ])("refuses the address in %s", (u) =>
    expect(fetchPage(u)).rejects.toMatchObject({ reason: "blocked_address" }));

  it("refuses a name if any of its addresses is private", async () => {
    const resolve = async () => [{ address: "93.184.215.14", family: 4 }, { address: "10.0.0.1", family: 4 }];
    await expect(fetchPage("http://mixed.test/", { resolve })).rejects.toMatchObject({ reason: "blocked_address" });
  });
});

describe("fetchPage against a local server", () => {
  let server: http.Server;
  let port: number;
  const seen: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const path = req.url ?? "/";
      seen.push(`${req.headers.host}${path}`);
      const html = { "content-type": "text/html; charset=utf-8" };
      const hop = /^\/hop\/(\d+)/.exec(path);
      if (hop) {
        const n = Number(hop[1]);
        return void res.writeHead(302, { location: n > 1 ? `/hop/${n - 1}` : "/ok" }).end();
      }
      if (path === "/ok") return void res.writeHead(200, html).end("<h1>café</h1>");
      if (path === "/latin") return void res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" }).end(Buffer.from([0xe9]));
      if (path === "/to-meta") return void res.writeHead(302, { location: "http://169.254.169.254/" }).end();
      if (path === "/to-inside") return void res.writeHead(302, { location: `http://inside.test:${port}/secret` }).end();
      if (path === "/to-file") return void res.writeHead(302, { location: "file:///etc/passwd" }).end();
      if (path === "/pdf") return void res.writeHead(200, { "content-type": "application/pdf" }).end("x");
      if (path === "/gone") return void res.writeHead(404, html).end("x");
      if (path === "/slow") return void res.writeHead(200, html).write("<p>");
      if (path === "/huge") {
        // No content-length, so only counting the bytes can stop it.
        res.writeHead(200, html);
        const chunk = Buffer.alloc(256 * 1024, "a");
        const push = () => { while (!res.destroyed && res.write(chunk)); };
        res.on("drain", push);
        return push();
      }
      res.writeHead(200, html).end("secret");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => { server.closeAllConnections(); server.close(); });

  // Pretends page.test is a public address, while the bytes stay on this machine.
  const local = (extra: FetchPageOptions = {}): FetchPageOptions => ({
    resolve: async (host) => [{ address: host === "page.test" ? "127.0.0.1" : host === "inside.test" ? "10.0.0.1" : host, family: 4 }],
    isAllowed: (a) => a === "127.0.0.1" || isPublicAddress(a),
    extraPorts: [port],
    ...extra,
  });
  const go = (path: string, extra?: FetchPageOptions) => fetchPage(`http://page.test:${port}${path}`, local(extra));

  it("returns the page and its final URL", async () => {
    await expect(go("/ok")).resolves.toEqual({ url: `http://page.test:${port}/ok`, html: "<h1>café</h1>" });
  });
  it("reads other character sets", async () => {
    expect((await go("/latin")).html).toBe("é");
  });
  it("follows three redirects and refuses a fourth", async () => {
    expect((await go(`/hop/${limits.redirects}`)).url).toContain("/ok");
    await expect(go(`/hop/${limits.redirects + 1}`)).rejects.toMatchObject({ reason: "too_many_redirects" });
  });
  it.each([["/to-meta", "blocked_address"], ["/to-inside", "blocked_address"], ["/to-file", "bad_url"]])(
    "checks again after the redirect %s", async (path, reason) => {
      await expect(go(path)).rejects.toMatchObject({ reason });
    });
  it("never contacted the inside address", () => {
    expect(seen.filter((s) => s.includes("inside.test") || s.includes("secret"))).toEqual([]);
  });
  it("connects to the address it checked, even if DNS changes its answer", async () => {
    const resolve = vi.fn().mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]).mockResolvedValue([{ address: "10.0.0.1", family: 4 }]);
    await expect(go("/ok", { resolve })).resolves.toMatchObject({ html: "<h1>café</h1>" });
    expect(resolve).toHaveBeenCalledTimes(1);
  });
  it.each([["/pdf", "not_html"], ["/gone", "http_error"], ["/huge", "too_large"]])("rejects %s", async (path, reason) => {
    await expect(go(path)).rejects.toMatchObject({ reason });
  });
  it("stops at the time limit, also while resolving", async () => {
    await expect(go("/slow", { ms: 200 })).rejects.toMatchObject({ reason: "timeout" });
    await expect(go("/ok", { ms: 200, resolve: () => new Promise(() => {}) })).rejects.toMatchObject({ reason: "timeout" });
  });
});
