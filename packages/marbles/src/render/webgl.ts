import { Geometry, Mesh, Program, Renderer } from "ogl";
import type { Painter } from "./painter";

const MAX_SPRITES = 256;

const vertex = /* glsl */ `#version 300 es
in vec2 position;
in vec4 aBox; in vec4 aTint; in vec4 aInfo;
uniform vec2 uSize;
out vec2 vP; flat out vec4 vBox; flat out vec4 vTint; flat out vec4 vInfo;
void main() {
  vP = position * 1.08; vBox = aBox; vTint = aTint; vInfo = aInfo;
  vec2 at = (aBox.xy + vP * aBox.z) / uSize * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
}`;

const fragment = /* glsl */ `#version 300 es
precision highp float;
uniform float uScale;
in vec2 vP; flat in vec4 vBox; flat in vec4 vTint; flat in vec4 vInfo;
out vec4 colour;

vec2 turn(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// 1 above the edge, 0 below, one pixel wide.
float cut(float v, float width) { return smoothstep(-width, width, v); }
// Turns a direction the way the marble lies.
vec3 lie(vec3 v, float roll, float lean) {
  v.xy = turn(v.xy, -roll);
  v.xz = turn(v.xz, lean);
  return v;
}

void main() {
  float shape = vInfo.x, seed = vInfo.y, frost = vInfo.z;
  float d = length(vP);
  float pixel = 1.0 / (vBox.z * uScale), soft = 1.5 * pixel;
  float edge = 1.0 - smoothstep(1.0 - soft, 1.0, d);
  float alpha = vTint.a;

  if (shape < 0.5) {
    float s = exp(-d * d * 3.2) * (1.0 - smoothstep(0.8, 1.06, d));
    colour = vec4(vTint.rgb, 1.0) * s * alpha;
    return;
  }
  if (shape > 1.5 && shape < 2.5) {
    float w = 1.0 - smoothstep(0.0, 3.0 / vBox.z, abs(d - 0.96));
    colour = vec4(vTint.rgb, 1.0) * w * alpha;
    return;
  }
  if (shape > 2.5) {
    vec2 q = abs(turn(vP, vBox.w));
    float cut = 1.0 - smoothstep(0.62, 0.7, q.x * (0.8 + seed * 0.6) + q.y);
    colour = vec4(mix(vTint.rgb, vec3(1.0), 0.25 * q.x), 1.0) * cut * alpha;
    return;
  }

  // A glass ball with a ribbon core and fine threads around it. The line of sight bends at the
  // front (1.45) and meets each layer as real geometry, so every stripe keeps a hard edge.
  vec2 face = vP * min(1.0, 0.998 / max(d, 0.001));
  vec3 n = vec3(face, sqrt(max(0.0, 1.0 - dot(face, face))));
  vec3 into = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / 1.45);
  float deep = -dot(n, into);
  vec3 glass = vTint.rgb, white = vec3(1.0);
  vec3 cream = mix(glass, vec3(1.0, 0.985, 0.95), 0.9);
  vec3 bright = mix(glass, white, 0.3) * 1.12, dark = glass * glass * 0.55 + glass * 0.12;

  // Light enters at the top left and gathers at the far side.
  vec3 far = n + into * 2.0 * deep;
  float gather = smoothstep(0.1, 1.0, dot(far, normalize(vec3(0.5, 0.72, -0.35))));
  vec3 c = mix(glass * 0.34, glass * 0.72, deep * deep);
  c += bright * gather * 0.75;

  float lean = (fract(seed * 7.31) - 0.5) * 0.9, twist = mix(1.5, 2.6, fract(seed * 3.77)) * (fract(seed * 5.3) < 0.5 ? -1.0 : 1.0);
  // Small marbles get fewer, wider ribbons, so they still read at a glance.
  float small = 1.0 - smoothstep(34.0, 90.0, vBox.z);
  float stripes = fract(seed * 11.7) < 0.35 + 0.4 * small ? 1.0 : 2.0, start = seed * 40.0;
  vec3 from = lie(n, vBox.w + seed * 6.2832, lean), way = lie(into, vBox.w + seed * 6.2832, lean);
  vec3 light = lie(normalize(vec3(-0.5, -0.68, 0.56)), vBox.w + seed * 6.2832, lean);
  float px = pixel;

  // Back threads, the core, then front threads: far to near.
  for (int layer = 0; layer < 3; layer++) {
    float size = layer == 1 ? 0.6 : 0.87;
    float half_ = dot(from, way), room = half_ * half_ - 1.0 + size * size;
    float cover = smoothstep(0.0, 1.0, room / max(fwidth(room), 1e-4));
    vec3 q = (from + way * (-half_ + (layer == 0 ? 1.0 : -1.0) * sqrt(max(room, 0.0)))) / size;
    float ring = length(q.yz), turnBy = twist * q.x;
    // cos and sin of a whole number of turns have no seam, unlike an angle.
    float angle = atan(q.z, q.y + 1e-5) + turnBy;
    float lit = max(0.0, dot(q, light));
    if (layer == 1) {
      float wave = cos(angle * stripes + start), slope = stripes * px / (size * max(ring, 0.12)) * 1.4;
      float wide = stripes < 1.5 ? 0.3 : 0.0;
      vec3 band = mix(dark, bright, cut(wave + 0.3 - wide, slope));
      band = mix(band, cream, cut(wave - 0.5 - wide * 0.7, slope));
      band = mix(band, glass * 1.1, cut(wave - 0.93 - wide * 0.12, slope) * (1.0 - small));
      // A second, thin ribbon on the far side keeps the back of the core from looking empty.
      band = mix(band, glass * 1.15, cut(-wave - 0.72 - wide * 0.4, slope) * 0.85);
      // Light from the top left, a dark turn at the sides, and a glow where light leaves.
      float side = smoothstep(0.0, 0.45, sqrt(max(room, 0.0)) / size);
      float glow = (0.3 + 1.0 * pow(lit, 0.8)) * mix(0.45, 1.0, side) + 0.38 * gather;
      c = mix(c, band * glow, cover * 0.97);
    } else {
      float many = stripes + 1.0;
      float wave = cos(angle * many + start * 1.7), slope = many * px / (size * max(ring, 0.12)) * 1.4;
      float thread = cut(wave - 0.955 + 0.03 * small, slope) * smoothstep(0.1, 0.28, ring);
      c = mix(c, mix(cream, bright, 0.2) * (0.55 + 0.6 * lit), cover * thread * (layer == 0 ? 0.3 : 0.75) * (1.0 - 0.35 * small));
    }
  }

  // Thick glass darkens just inside the edge, and the very edge catches the room.
  c *= 1.0 - 0.5 * smoothstep(0.8, 0.985, d);
  float glance = pow(1.0 - n.z, 4.0);
  c += mix(glass, white, 0.6) * glance * (0.12 + 0.75 * max(0.0, dot(face, vec2(0.55, 0.8))) + 0.4 * max(0.0, -face.y));
  c += bright * smoothstep(0.66, 0.9, dot(face, vec2(0.53, 0.78))) * (1.0 - smoothstep(0.93, 0.99, d)) * 0.5;

  // Clouded glass hides what is inside.
  c = mix(c, mix(glass, vec3(0.8, 0.85, 0.83), 0.72) * (0.3 + 0.66 * max(0.0, dot(n, normalize(vec3(-0.4, -0.6, 0.7)))) + 0.22 * gather), frost);

  // A soft-cornered window, bent by the front, and its small echo at the far side.
  vec2 w = turn(vP - vec2(-0.4, -0.5), 0.68);
  w.y -= w.x * w.x * 0.55;
  vec2 pane = abs(w) - vec2(0.2, 0.055);
  float pan = length(max(pane, 0.0)) + min(max(pane.x, pane.y), 0.0) - 0.06;
  float window = 1.0 - smoothstep(-px, px, pan);
  float echo = 1.0 - smoothstep(0.03, 0.05 + px, length((vP - vec2(0.45, 0.61)) * vec2(1.0, 1.3)));
  c = mix(c, white, (window * (0.95 - 0.5 * smoothstep(-0.11, 0.13, w.y)) + echo * 0.6) * mix(1.0, 0.3, frost));

  colour = vec4(clamp(c, 0.0, 1.0), 1.0) * edge * alpha;
}`;

/** Names of drivers that only imitate a graphics card, on the processor: Chrome's, Linux's, Windows' and Apple's. */
export const imitated = (name: string): boolean => /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);

/** Asks on a spare canvas: once a canvas has held WebGL, it can never be drawn on in 2D. */
function hasCard(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !imitated(name);
}

export function webglPainter(canvas: HTMLCanvasElement): Painter | null {
  // Asks first: once OGL fails, it has already logged an error. A PC that would draw this on
  // its processor gets the lighter 2D painter instead. Browsers do not always admit that, so the name counts too.
  if (!hasCard() || !canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true, alpha: true, premultipliedAlpha: true, depth: false, antialias: false })) return null;
  const renderer = new Renderer({ canvas, alpha: true, premultipliedAlpha: true, depth: false, antialias: false });
  const gl = renderer.gl;
  gl.clearColor(0, 0, 0, 0);

  const instances = () => ({ instanced: 1, size: 4, data: new Float32Array(MAX_SPRITES * 4), usage: gl.DYNAMIC_DRAW });
  const geometry = new Geometry(gl, {
    position: { size: 2, data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]) },
    aBox: instances(),
    aTint: instances(),
    aInfo: instances(),
  });
  const size = { value: [1, 1] }, scale = { value: 1 };
  const program = new Program(gl, {
    vertex, fragment, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
    uniforms: { uSize: size, uScale: scale },
  });
  program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const mesh = new Mesh(gl, { geometry, program, mode: gl.TRIANGLE_STRIP, frustumCulled: false });
  const { aBox, aTint, aInfo } = geometry.attributes as Record<"aBox" | "aTint" | "aInfo", { data: Float32Array; needsUpdate: boolean }>;

  return {
    kind: "webgl",
    resize(width, height, dpr) {
      renderer.dpr = dpr;
      scale.value = dpr;
      renderer.setSize(width, height);
      size.value = [width, height];
    },
    draw(sprites) {
      const count = Math.min(sprites.length, MAX_SPRITES);
      for (let i = 0; i < count; i++) {
        const s = sprites[i]!;
        aBox.data.set([s.x, s.y, s.r, s.angle], i * 4);
        aTint.data.set([...s.colour, s.alpha], i * 4);
        aInfo.data.set([s.shape, s.seed, s.frost, 0], i * 4);
      }
      aBox.needsUpdate = aTint.needsUpdate = aInfo.needsUpdate = true;
      geometry.instancedCount = count;
      if (count) renderer.render({ scene: mesh });
      else gl.clear(gl.COLOR_BUFFER_BIT);
    },
    destroy() {
      geometry.remove();
      program.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
