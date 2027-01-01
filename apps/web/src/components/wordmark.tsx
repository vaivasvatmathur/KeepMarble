"use client";
import { useEffect, useRef } from "react";

const WORD = "keepmarble", RATIO = 0.262;
const vertex = "attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
/** Ink on water, as on marbled paper: each pass folds the last one, and thin veins follow the edges. Then the light of glass. */
const fragment = `precision highp float;
varying vec2 uv; uniform sampler2D ink; uniform vec2 px; uniform float ratio, time, dark; uniform vec3 stir;
vec3 pick(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  float s = fract(t) * 4.0, e = 0.06;
  vec3 x = mix(a, b, smoothstep(1.0 - e, 1.0 + e, s));
  x = mix(x, c, smoothstep(2.0 - e, 2.0 + e, s)); x = mix(x, d, smoothstep(3.0 - e, 3.0 + e, s));
  return mix(x, a, smoothstep(4.0 - e, 4.0, s));
}
void main() {
  float word = texture2D(ink, uv).r;
  if (word < 0.004) { gl_FragColor = vec4(0.0); return; }
  vec2 q = vec2(uv.x, uv.y * ratio) * 8.5, from = q - stir.xy * 8.5;
  float turn = stir.z * 2.6 * exp(-dot(from, from) * 2.2), s = sin(turn), c = cos(turn);
  q = stir.xy * 8.5 + mat2(c, -s, s, c) * from;
  for (float i = 1.0; i < 5.0; i++) q += vec2(sin(q.y * i * 1.15 + time + i * 1.7), cos(q.x * i * 0.95 - time * 0.8 + i * 2.3)) * 0.62 / i;
  float f = q.x * 0.16 + q.y * 0.42;
  vec3 deep = mix(vec3(0.047, 0.216, 0.169), vec3(0.106, 0.424, 0.322), dark), leaf = mix(vec3(0.133, 0.447, 0.337), vec3(0.330, 0.690, 0.545), dark);
  vec3 honey = vec3(0.890, 0.580, 0.170), milk = vec3(0.970, 0.925, 0.815);
  vec3 col = pick(f, deep, leaf, deep * 1.25, mix(leaf, vec3(0.060, 0.380, 0.420), 0.65));
  float vein = abs(fract(f * 2.0 + 0.5) - 0.5), fine = abs(fract(f * 4.0 + 0.3) - 0.5);
  col = mix(col, honey, 1.0 - smoothstep(0.050, 0.085, vein));
  col = mix(col, milk, 1.0 - smoothstep(0.018, 0.045, fine));
  // The letter's soft copy gives its slope: bright at the top left, deep at the bottom right.
  float soft = texture2D(ink, uv).g;
  vec2 slope = vec2(texture2D(ink, uv + vec2(px.x, 0.0)).g - texture2D(ink, uv - vec2(px.x, 0.0)).g, texture2D(ink, uv + vec2(0.0, px.y)).g - texture2D(ink, uv - vec2(0.0, px.y)).g);
  float light = dot(slope, normalize(vec2(1.0, -1.3)));
  col += vec3(1.0, 0.98, 0.92) * smoothstep(0.05, 0.34, light) * 0.62;
  col *= 1.0 - smoothstep(0.02, 0.4, -light) * 0.42;
  col *= 0.9 + 0.16 * soft;
  gl_FragColor = vec4(min(col, 1.0) * word, word);
}`;

function program(gl: WebGLRenderingContext): WebGLProgram | null {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null;
}

/**
 * The name, cut from swirled glass. It flows once when it comes into view and while the pointer stirs it,
 * and draws nothing in between. Without WebGL the plain letters under it stay.
 */
export function Wordmark({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
    const made = gl && program(gl);
    if (!gl || !made) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)"), dusk = matchMedia("(prefers-color-scheme: dark)");
    gl.useProgram(made);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(made, "p");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const at = (name: string) => gl.getUniformLocation(made, name);
    const u = { px: at("px"), ratio: at("ratio"), time: at("time"), dark: at("dark"), stir: at("stir") };
    gl.uniform1f(u.ratio, RATIO);
    let width = 0, frame = 0, last = 0, time = 2.4, speed = 0, over = false, x = 0.5, y = RATIO / 2, twist = 0;

    const draw = (now: number) => {
      frame = 0;
      const step = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      speed += ((over ? 0.5 : 0) - speed) * Math.min(1, step * 1.6);
      twist += ((over ? 1 : 0) - twist) * Math.min(1, step * 2.4);
      time += speed * step;
      const theme = document.documentElement.dataset.theme;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.px, 2 / canvas.width, 2 / canvas.height);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.dark, (theme ? theme === "dark" : dusk.matches) ? 1 : 0);
      gl.uniform3f(u.stir, x, y, twist);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.dataset.drawn = "true";
      if (!still.matches && (over || speed > 0.01 || twist > 0.01)) frame = requestAnimationFrame(draw);
    };
    const ask = () => { if (!frame && width) { last = performance.now(); frame = requestAnimationFrame(draw); } };
    const lay = () => {
      if (!canvas.clientWidth || canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      const w = Math.round(width * Math.min(2, devicePixelRatio)), h = Math.round(w * RATIO);
      Object.assign(canvas, { width: w, height: h });
      const layer = (blur: number, colour: string) => {
        const c = new OffscreenCanvas(w, h).getContext("2d")!, face = getComputedStyle(canvas).fontFamily;
        c.font = `100px ${face}`;
        const m = c.measureText(WORD), size = (100 * w * 0.985) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
        c.font = `${size}px ${face}`;
        const r = c.measureText(WORD);
        c.fillStyle = colour;
        if (blur) c.filter = `blur(${blur}px)`;
        c.fillText(WORD, r.actualBoundingBoxLeft + w * 0.0075, (h + r.actualBoundingBoxAscent - r.actualBoundingBoxDescent) / 2);
        return c;
      };
      // Sharp letters in red and a soft copy in green. The soft one runs past the edges, so the slope there is true.
      const sharp = new OffscreenCanvas(w, h).getContext("2d")!;
      sharp.fillRect(0, 0, w, h);
      sharp.globalCompositeOperation = "lighter";
      sharp.drawImage(layer(0, "#f00").canvas, 0, 0);
      sharp.drawImage(layer(Math.max(1, w / 260), "#0f0").canvas, 0, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sharp.getImageData(0, 0, w, h));
      ask();
    };
    const move = (e: PointerEvent) => {
      if (still.matches) return;
      x = e.offsetX / width;
      y = RATIO - e.offsetY / width;
      over = true;
      ask();
    };
    const leave = () => { over = false; };
    const size = new ResizeObserver(lay);
    const seen = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting || still.matches) return;
      speed = 1.3;
      ask();
      seen.disconnect();
    }, { threshold: 0.4 });
    const themed = new MutationObserver(ask);
    let gone = false;
    void document.fonts.load(`100px ${getComputedStyle(canvas).fontFamily}`, WORD).catch(() => undefined).then(() => {
      if (gone) return;
      size.observe(canvas);
      seen.observe(canvas);
    });
    themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    dusk.addEventListener("change", ask);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    const lost = () => { delete canvas.dataset.drawn; };
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      gone = true;
      size.disconnect();
      seen.disconnect();
      themed.disconnect();
      cancelAnimationFrame(frame);
      dusk.removeEventListener("change", ask);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", lost);
    };
  }, []);
  return (
    <div aria-hidden className={`wordmark ${className}`} style={{ aspectRatio: 1 / RATIO }}>
      <canvas ref={ref} /><span>{WORD}</span>
    </div>
  );
}
