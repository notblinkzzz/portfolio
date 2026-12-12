/**
 * GPU liquid: a metaball field drawn by one WebGL2 fragment shader (no library). The page hands it
 * circles ("balls", in CSS px relative to the canvas) and, optionally, a box filled to a sloshing level;
 * nearby shapes merge like thick paint. Inside the liquid it can show a texture (a bitmap placed at a
 * rect), with a small lens wobble near the edges.
 *
 * Built for smoothness on every device (2026-12-13): it replaced SVG goo filters, which browsers
 * blur on the CPU every frame. Per frame only uniforms change; the shader runs only inside the box
 * the liquid covers (scissor); the edge is anti-aliased from the field itself (no blur pass); and if
 * frames run long, it renders at a lower resolution (liquid edges are soft, so that's invisible).
 */

export const MAX_BALLS = 64;

/** Iso level of one ball's kernel at its radius: (1 - 1/4)^3, so a lone ball draws exactly at radius r. */
const THRESHOLD = 0.421875;
/** How far (px) the box's field reaches past its edge, so drops near it merge into it. */
const BOX_REACH = 24;

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
#define MAX ${MAX_BALLS}
#define PI 3.14159265
#define T ${THRESHOLD}
uniform vec2 uRes;
uniform float uScale;
uniform vec3 uBalls[MAX];
uniform int uCount;
uniform vec3 uInk;
uniform sampler2D uTex;
uniform vec4 uTexRect;
uniform int uTexMode;
uniform float uRefract;
uniform int uHasBox;
uniform vec4 uBox;
uniform vec4 uWave;
out vec4 outColor;

float ballField(vec2 p) {
  float f = 0.0;
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    vec3 b = uBalls[i];
    vec2 d = p - b.xy;
    float q = dot(d, d) / (4.0 * b.z * b.z);
    if (q < 1.0) { float k = 1.0 - q; f += k * k * k; }
  }
  return f;
}

float boxField(vec2 p) {
  if (uHasBox == 0) return 0.0;
  float left = uBox.x;
  float right = uBox.x + uBox.z;
  float bottom = uBox.y + uBox.w;
  float u = clamp((p.x - left) / uBox.z, 0.0, 1.0);
  float wave = 0.65 * sin(u * PI * 6.0 + uWave.z) + 0.35 * sin(u * PI * 11.0 + uWave.w);
  float surface = uBox.y + max(0.0, uBox.w * (1.0 - uWave.x) + uWave.y * wave);
  float sdf = max(max(left - p.x, p.x - right), max(surface - p.y, p.y - bottom));
  return T * clamp(1.0 - sdf / ${BOX_REACH.toFixed(1)}, 0.0, 4.0);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float fc = boxField(p);
  float F = ballField(p) + fc;
  // Derivatives before any branch: anti-aliasing and the lens both come from the field's slope.
  float w = max(fwidth(F), 1e-4);
  float wc = max(fwidth(fc), 1e-4);
  vec2 grad = vec2(dFdx(F), -dFdy(F)) * uScale;
  float alpha = clamp((F - T) / w + 0.5, 0.0, 1.0);
  if (alpha <= 0.0) { outColor = vec4(0.0); return; }
  vec3 color = uInk;
  if (uTexMode > 0) {
    float mask = uTexMode == 2 ? clamp((fc - T) / wc + 0.5, 0.0, 1.0) : 1.0;
    float edge = 1.0 - clamp((F - T) / 0.55, 0.0, 1.0);
    vec2 offset = -grad / (length(grad) + 1e-4) * uRefract * edge;
    vec2 uv = (p + offset - uTexRect.xy) / uTexRect.zw;
    vec4 tex = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? vec4(0.0) : texture(uTex, uv);
    color = uInk * (1.0 - mask * tex.a) + tex.rgb * mask;
  }
  outColor = vec4(color * alpha, alpha);
}`;

export interface LiquidBox {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Fill level, 0–1. 0 hides the box. */
  level: number;
  /** Surface wave height (px) and its two phases (radians). */
  amplitude: number;
  phaseA: number;
  phaseB: number;
}

export interface LiquidRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Options {
  /** Highest device-pixel ratio to render at. */
  maxDpr?: number;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("LiquidCanvas shader:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** Parses a computed CSS colour ("rgb(r, g, b)" or "#rrggbb") into 0–1 channels. */
export function cssColorToRgb(value: string): [number, number, number] {
  const hex = value.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return [parts[0] / 255, parts[1] / 255, parts[2] / 255];
}

export class LiquidCanvas {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private program: WebGLProgram;
  private texture: WebGLTexture | null = null;
  private balls = new Float32Array(MAX_BALLS * 3);
  private box: LiquidBox | null = null;
  private width = 1;
  private height = 1;
  private maxDpr: number;
  /** Resolution step for slow devices: 1, then 0.75, then 0.5 of the device-pixel ratio. */
  private quality = 1;
  private slowFrames = 0;
  private lastTime = 0;
  private lost = false;

  /** Returns null where WebGL2 isn't available, so callers keep their fallback. */
  static create(canvas: HTMLCanvasElement, options: Options = {}) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true, powerPreference: "high-performance" });
    if (!gl) return null;
    try {
      return new LiquidCanvas(canvas, gl, options);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, options: Options) {
    this.canvas = canvas;
    this.gl = gl;
    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
    this.maxDpr = options.maxDpr ?? (cores <= 4 ? 1.5 : 2);
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) throw new Error("LiquidCanvas: shader setup failed");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("LiquidCanvas: link failed");
    this.program = program;
    gl.useProgram(program);
    for (const name of ["uRes", "uScale", "uBalls", "uCount", "uInk", "uTex", "uTexRect", "uTexMode", "uRefract", "uHasBox", "uBox", "uWave"]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    // One triangle that covers the screen.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(this.uniforms.uTex, 0);
    gl.uniform1f(this.uniforms.uRefract, 0);
    gl.uniform3f(this.uniforms.uInk, 1, 1, 1);
    gl.uniform1i(this.uniforms.uTexMode, 0);
    gl.uniform1i(this.uniforms.uHasBox, 0);
    gl.clearColor(0, 0, 0, 0);
    canvas.addEventListener("webglcontextlost", this.handleLost);
  }

  private handleLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };

  /** True once the GPU context is gone (callers fall back to their non-WebGL path). */
  get isLost() {
    return this.lost || this.gl.isContextLost();
  }

  private get scale() {
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    return Math.min(dpr, this.maxDpr) * this.quality;
  }

  /** Sets the canvas's CSS size (px); the backing store follows the capped DPR and quality step. */
  setSize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applySize();
  }

  private applySize() {
    const scale = this.scale;
    const w = Math.max(1, Math.round(this.width * scale));
    const h = Math.max(1, Math.round(this.height * scale));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  setInk(rgb: [number, number, number]) {
    this.gl.uniform3f(this.uniforms.uInk, rgb[0], rgb[1], rgb[2]);
  }

  /**
   * Shows `source` inside the liquid at `rect` (CSS px). mode "liquid": anywhere the liquid is;
   * "box": only inside the filled box. Pass null to show plain ink.
   */
  setTexture(source: TexImageSource | null, rect?: LiquidRect, mode: "liquid" | "box" = "liquid") {
    const gl = this.gl;
    if (!source) {
      gl.uniform1i(this.uniforms.uTexMode, 0);
      return;
    }
    if (!this.texture) this.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.uTexMode, mode === "box" ? 2 : 1);
    if (rect) this.setTextureRect(rect);
  }

  setTextureRect(rect: LiquidRect) {
    this.gl.uniform4f(this.uniforms.uTexRect, rect.x, rect.y, Math.max(1, rect.width), Math.max(1, rect.height));
  }

  /** Lens wobble near the liquid's edge, in CSS px (0 = none). */
  setRefraction(px: number) {
    this.gl.uniform1f(this.uniforms.uRefract, px);
  }

  setBox(box: LiquidBox | null) {
    this.box = box && box.level > 0 ? box : null;
  }

  /** Clears the canvas (nothing drawn). */
  clear() {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /**
   * Draws one frame. `balls` holds x, y, r triples (CSS px); `time` is the frame timestamp (ms), used
   * to step the resolution down if frames keep running long.
   */
  draw(balls: ArrayLike<number>, count: number, time?: number) {
    if (this.isLost) return;
    const gl = this.gl;
    this.adapt(time);
    const n = Math.min(count, MAX_BALLS);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let used = 0;
    for (let i = 0; i < n; i += 1) {
      const r = balls[i * 3 + 2];
      if (r <= 0.05) continue;
      const x = balls[i * 3];
      const y = balls[i * 3 + 1];
      this.balls[used * 3] = x;
      this.balls[used * 3 + 1] = y;
      this.balls[used * 3 + 2] = r;
      used += 1;
      // A ball's field reaches 2r.
      minX = Math.min(minX, x - r * 2);
      maxX = Math.max(maxX, x + r * 2);
      minY = Math.min(minY, y - r * 2);
      maxY = Math.max(maxY, y + r * 2);
    }
    const box = this.box;
    if (box) {
      gl.uniform1i(this.uniforms.uHasBox, 1);
      gl.uniform4f(this.uniforms.uBox, box.left, box.top, box.width, box.height);
      gl.uniform4f(this.uniforms.uWave, box.level, box.amplitude, box.phaseA, box.phaseB);
      minX = Math.min(minX, box.left - BOX_REACH);
      maxX = Math.max(maxX, box.left + box.width + BOX_REACH);
      minY = Math.min(minY, box.top - BOX_REACH - Math.abs(box.amplitude));
      maxY = Math.max(maxY, box.top + box.height + BOX_REACH);
    } else {
      gl.uniform1i(this.uniforms.uHasBox, 0);
    }

    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!used && !box) return;

    const scale = this.canvas.width / this.width;
    const sx = Math.max(0, Math.floor(minX * scale) - 2);
    const sy = Math.max(0, Math.floor(minY * scale) - 2);
    const ex = Math.min(this.canvas.width, Math.ceil(maxX * scale) + 2);
    const ey = Math.min(this.canvas.height, Math.ceil(maxY * scale) + 2);
    if (ex <= sx || ey <= sy) return;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx, this.canvas.height - ey, ex - sx, ey - sy);

    gl.uniform2f(this.uniforms.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.uScale, scale);
    gl.uniform1i(this.uniforms.uCount, used);
    gl.uniform3fv(this.uniforms.uBalls, this.balls);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Steps the resolution down after a run of long frames (never back up within a session). */
  private adapt(time?: number) {
    if (time === undefined) return;
    const delta = this.lastTime ? time - this.lastTime : 0;
    this.lastTime = time;
    // Ignore pauses (tab switches, the loop sleeping) and count only consistent slowness.
    if (delta > 0 && delta < 200) {
      this.slowFrames = delta > 22 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
      if (this.slowFrames > 24 && this.quality > 0.5) {
        this.quality = this.quality > 0.75 ? 0.75 : 0.5;
        this.slowFrames = 0;
        this.applySize();
      }
    }
  }

  /** Forgets the last frame time, so a restart after a pause doesn't count as a slow frame. */
  resetClock() {
    this.lastTime = 0;
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    const gl = this.gl;
    if (this.texture) gl.deleteTexture(this.texture);
    gl.deleteProgram(this.program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
