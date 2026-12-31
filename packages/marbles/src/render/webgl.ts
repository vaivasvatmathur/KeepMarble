import { Geometry, Mesh, Program, Renderer, Texture } from "ogl";
import { drawIcon, iconNames, type Painter } from "./painter";

const MAX_SPRITES = 256;
const CELL = 64;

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
uniform sampler2D uIcons;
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

  // A glass ball: look through the front at a ribbon inside, bent by the curve.
  float z = sqrt(max(0.0, 1.0 - d * d));
  vec3 n = vec3(vP, z);
  vec2 bent = vP * (0.55 + 0.45 * z);
  vec2 q = turn(bent, vBox.w + seed * 6.2832);
  float wave = q.y + 0.34 * sin(q.x * (2.6 + seed * 2.0) + seed * 9.0);
  float ribbon = smoothstep(0.24, 0.04, abs(wave)) * smoothstep(0.95, 0.4, length(q));
  float thread = smoothstep(0.07, 0.01, abs(wave - 0.32)) * smoothstep(0.85, 0.4, length(q));

  vec3 glass = vTint.rgb;
  // Light enters at the top left and gathers at the bottom right.
  float gather = pow(max(0.0, dot(normalize(vec3(0.45, 0.6, 0.55)), n)), 2.5);
  vec3 c = glass * (0.58 + 0.3 * z);
  c = mix(c, glass * 0.42, smoothstep(0.5, 0.2, abs(wave + 0.42)) * smoothstep(0.95, 0.5, length(q)) * 0.55);
  c = mix(c, mix(glass, vec3(1.0), 0.72), ribbon * 0.72);
  c = mix(c, mix(glass, vec3(1.0), 0.85), thread * 0.7);
  c += glass * gather * 0.55 + vec3(0.12) * gather;
  float rim = pow(1.0 - z, 3.0);
  c = mix(c, glass * 0.36, rim * 0.6);
  c += vec3(0.5) * smoothstep(0.86, 0.95, d) * smoothstep(1.0, 0.95, d) * max(0.0, -vP.y);

  // Clouded glass hides what is inside.
  c = mix(c, mix(glass, vec3(0.86, 0.9, 0.89), 0.68) * (0.78 + 0.22 * z), frost);

  float icon = vInfo.w;
  if (icon > 0.5) {
    bool dark = icon > 100.0;
    float cell = floor(mod(icon, 100.0)) - 1.0;
    vec2 uv = vP / 0.8 + 0.5;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
      float ink = texture(uIcons, vec2((cell + uv.x) / ${iconNames.length}.0, uv.y)).a;
      c = mix(c, dark ? vec3(0.043, 0.086, 0.078) : vec3(1.0), ink);
    }
  }

  // Daylight from the window: a soft band that follows the curve of the glass.
  float around = atan(vP.y, vP.x) + 2.25;
  float band = smoothstep(0.62, 0.3, abs(around)) * smoothstep(0.13, 0.05, abs(d - 0.72));
  float dot_ = smoothstep(0.075, 0.03, length(vP - vec2(0.52, 0.6)));
  c = mix(c, vec3(1.0), (band * 0.82 + dot_ * 0.5) * mix(1.0, 0.35, frost));

  colour = vec4(clamp(c, 0.0, 1.0), 1.0) * edge * alpha;
}`;

export function webglPainter(canvas: HTMLCanvasElement): Painter | null {
  // Asks first: once OGL fails, it has already logged an error.
  if (!canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, depth: false, antialias: false })) return null;
  const renderer = new Renderer({ canvas, alpha: true, premultipliedAlpha: true, depth: false, antialias: false });
  const gl = renderer.gl;
  gl.clearColor(0, 0, 0, 0);

  const atlas = document.createElement("canvas");
  atlas.width = CELL * iconNames.length;
  atlas.height = CELL;
  const pen = atlas.getContext("2d")!;
  pen.strokeStyle = "#fff";
  iconNames.forEach((name, i) => {
    pen.save();
    pen.translate(i * CELL, 0);
    drawIcon(pen, name, CELL);
    pen.restore();
  });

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
    uniforms: { uSize: size, uIcons: { value: new Texture(gl, { image: atlas, flipY: false, generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR }) } },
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
        const icon = s.icon ? iconNames.indexOf(s.icon) + 1 + (s.darkInk ? 100 : 0) : 0;
        aBox.data.set([s.x, s.y, s.r, s.angle], i * 4);
        aTint.data.set([...s.colour, s.alpha], i * 4);
        aInfo.data.set([s.shape, s.seed, s.frost, icon], i * 4);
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
