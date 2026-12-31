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
in vec2 vP; flat in vec4 vBox; flat in vec4 vTint; flat in vec4 vInfo;
out vec4 colour;

vec2 turn(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

void main() {
  float shape = vInfo.x, seed = vInfo.y, frost = vInfo.z;
  float d = length(vP);
  float soft = 1.5 / vBox.z;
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

  // A clear ball with a twist of coloured glass inside, seen through the curve of the front.
  float z = sqrt(max(0.0, 1.0 - d * d));
  vec3 n = vec3(vP, z);
  vec3 glass = vTint.rgb;
  vec2 q = turn(vP * (0.62 + 0.38 * z), vBox.w + seed * 6.2832);
  float gather = pow(max(0.0, dot(normalize(vec3(0.42, 0.62, 0.45)), n)), 3.0);

  vec3 c = mix(vec3(0.045, 0.085, 0.075), glass, 0.2 + 0.16 * (1.0 - z));
  c += glass * gather * 0.42;

  float along = clamp(q.x / 0.8, -1.0, 1.0);
  float taper = sqrt(max(0.0, 1.0 - along * along));
  for (int k = 0; k < 3; k++) {
    float phase = seed * 17.0 + q.x * (2.3 + seed) + float(k) * 2.094;
    float facing = cos(phase);
    float middle = 0.3 * sin(phase) * taper;
    float wide = (0.045 + 0.17 * abs(facing)) * taper;
    float at = (q.y - middle) / max(wide, 0.001);
    float sheet = (1.0 - smoothstep(0.72, 1.0, abs(at))) * step(0.02, taper);
    vec3 dye = k == 2 ? mix(glass, vec3(1.0), 0.78) : k == 1 ? mix(glass, vec3(1.0), 0.22) : glass * 1.12;
    // Each sheet is lit along one edge and falls into shade at the other.
    dye *= 0.62 + 0.38 * facing + 0.3 * at;
    c = mix(c, max(dye, 0.0), sheet * (0.62 + 0.3 * facing));
  }

  // The edge bends in the dark of the room, then catches the light.
  c *= 1.0 - 0.55 * smoothstep(0.62, 0.95, d);
  float rim = smoothstep(0.86, 0.97, d);
  c += mix(glass, vec3(1.0), 0.45) * rim * (0.16 + 0.5 * max(0.0, dot(vP, vec2(0.5, 0.72))) + 0.34 * max(0.0, -vP.y));
  c += mix(glass, vec3(1.0), 0.35) * smoothstep(0.5, 0.86, d) * (1.0 - smoothstep(0.86, 0.94, d)) * gather * 0.75;

  // Clouded glass hides what is inside.
  c = mix(c, mix(glass, vec3(0.74, 0.79, 0.77), 0.8) * (0.42 + 0.4 * z + 0.24 * -vP.y), frost);

  // One soft window light, and its small echo.
  float around = atan(vP.y, vP.x) + 2.2;
  float band = smoothstep(0.55, 0.2, abs(around)) * smoothstep(0.1, 0.02, abs(d - 0.74));
  float echo = smoothstep(0.06, 0.02, length(vP - vec2(0.46, 0.64)));
  c = mix(c, vec3(1.0), (band * 0.86 + echo * 0.5) * mix(1.0, 0.28, frost));

  colour = vec4(clamp(c, 0.0, 1.0), 1.0) * edge * alpha;
}`;

export function webglPainter(canvas: HTMLCanvasElement): Painter | null {
  // Asks first: once OGL fails, it has already logged an error. A PC that would draw this on
  // its processor gets the lighter 2D painter instead.
  if (!canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true, alpha: true, premultipliedAlpha: true, depth: false, antialias: false })) return null;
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
  const size = { value: [1, 1] };
  const program = new Program(gl, {
    vertex, fragment, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
    uniforms: { uSize: size },
  });
  program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const mesh = new Mesh(gl, { geometry, program, mode: gl.TRIANGLE_STRIP, frustumCulled: false });
  const { aBox, aTint, aInfo } = geometry.attributes as Record<"aBox" | "aTint" | "aInfo", { data: Float32Array; needsUpdate: boolean }>;

  return {
    kind: "webgl",
    resize(width, height, dpr) {
      renderer.dpr = dpr;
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
