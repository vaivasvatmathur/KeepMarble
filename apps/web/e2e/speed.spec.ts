import { expect, test } from "@playwright/test";

// The frame rate gate. Needs a visible window and a real GPU, so it runs only with SPEED=1.
test.skip(!process.env.SPEED, "only on request");
test.use({ headless: false, viewport: { width: 1280, height: 800 } });

test("60 marbles, pointer always moving", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/demo");
  await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", "webgl");
  await page.evaluate(async () => {
    const ask = <T>(r: IDBRequest<T>) => new Promise<T>((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
    const db = await ask(indexedDB.open("keepmarble-demo"));
    const store = db.transaction("notes", "readwrite").objectStore("notes");
    const base = await ask(store.get("sample-desk"));
    for (let i = await ask(store.count()); i < 60; i++) await ask(store.put({ ...base, id: `extra-${i}`, title: `Extra ${i}` }));
    db.close();
  });
  await page.reload();
  await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", "webgl");
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(60);
  await expect(page.getByRole("list", { name: "Bags" })).toHaveCount(0);
  await page.locator(".stage canvas").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);

  const run = (seconds: number, moving: boolean) => page.evaluate(async ({ seconds, moving }) => {
    const canvas = document.querySelector(".stage canvas") as HTMLCanvasElement & { tray: { resting: boolean } };
    const box = canvas.getBoundingClientRect();
    const gaps: number[] = [];
    let last = 0, awake = 0;
    const start = performance.now();
    await new Promise<void>((done) => {
      const tick = (now: number) => {
        if (last) gaps.push(now - last);
        last = now;
        if (!canvas.tray.resting) awake++;
        const t = (now - start) / 1000;
        if (moving) canvas.dispatchEvent(new PointerEvent("pointermove", {
          bubbles: true, pointerId: 1, pointerType: "mouse",
          clientX: box.left + box.width * (0.5 + 0.45 * Math.sin(t * 2.1)), clientY: box.bottom - 60 - 50 * Math.sin(t * 3.3),
        }));
        if (t < seconds) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    gaps.sort((a, b) => a - b);
    const at = (q: number) => Number(gaps[Math.floor((gaps.length - 1) * q)]!.toFixed(1));
    return {
      fps: Number((1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toFixed(1)), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1),
      over20ms: gaps.filter((g) => g > 20).length, frames: gaps.length, awakeShare: Number((awake / (gaps.length + 1)).toFixed(2)),
    };
  }, { seconds, moving });

  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl")!;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
  });
  const still = await run(3, false);
  await cdp.send("Performance.enable");
  const cost = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const before = await cost();
  const moving = await run(12, true);
  const after = await cost();
  const work = Number((((after.TaskDuration! - before.TaskDuration!) * 1000) / moving.frames).toFixed(2));
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const slowed = await run(8, true);
  console.log(JSON.stringify({ gpu, dpr: await page.evaluate(() => devicePixelRatio), still, moving, mainThreadMsPerFrame: work, cpuSlowed4x: slowed }, null, 1));
  expect(moving.awakeShare).toBeGreaterThan(0.95);
  expect(moving.fps).toBeGreaterThanOrEqual(59);
  expect(moving.p95).toBeLessThan(20);
});
