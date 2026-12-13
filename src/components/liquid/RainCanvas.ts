/**
 * GPU rain with water that builds up (2026-12-13, Credentials hero). One WebGL2 fragment shader
 * draws everything: thin diagonal streaks in hashed lanes (procedural, no per-drop data), and the
 * water body below a surface given as WATER_COLUMNS heights (a small wave simulation on the CPU,
 * see HeroRain), smoothly interpolated. Drawn white; the page blends it with
 * `mix-blend-mode: difference`, so the compositor flips whatever it overlaps (white text turns
 * black, the dark page turns white, and the reverse in the light theme) at no extra cost.
 */

/** The most surface heights the shader receives (fewer on narrow screens: see RainFrame.columns). */
export const WATER_COLUMNS = 96;

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
#define COLUMNS ${WATER_COLUMNS}
uniform vec2 uRes;      // CSS px
uniform float uScale;   // device px per CSS px
uniform float uTime;    // s
uniform float uStop;    // s: drops that set off after this never fall (the rain has stopped)
uniform float uSurface; // CSS px from the top: the still water level
uniform float uWaves[COLUMNS]; // CSS px: the surface's offset at evenly spaced columns
uniform int uCount;            // how many of them are in use
out vec4 outColor;

const vec2 DIR = vec2(0.5299, 0.8480);   // fall direction (about 32° from vertical)
const vec2 PERP = vec2(0.8480, -0.5299);
const float LANE = 34.0; // narrower lanes and more, closer drops: heavier rain (user request, 2026-12-13; was 46)

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float wave(int i) { return uWaves[clamp(i, 0, uCount - 1)]; }

/** The surface at x: a Catmull-Rom curve through the column heights, so it is smooth, not faceted. */
float surfaceAt(float x) {
  float f = clamp(x / uRes.x, 0.0, 1.0) * float(uCount - 1);
  int i = int(floor(f));
  float t = f - float(i);
  float p0 = wave(i - 1);
  float p1 = wave(i);
  float p2 = wave(i + 1);
  float p3 = wave(i + 2);
  float y = 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t * t + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t * t * t);
  return uSurface + y;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale;
  float px = 1.0 / uScale;

  // Water: everything below the surface.
  float water = clamp((p.y - surfaceAt(p.x)) / px + 0.5, 0.0, 1.0);

  // Rain: one lane per strip across the fall direction; each lane drops streaks at its own pace.
  float rain = 0.0;
  if (water < 1.0) {
    float across = dot(p, PERP);
    float along = dot(p, DIR);
    float lane = floor(across / LANE);
    float h1 = hash(vec2(lane, 1.7));
    float h2 = hash(vec2(lane, 9.1));
    float speed = 760.0 + 420.0 * h1;     // px/s
    float period = 380.0 + 460.0 * h2;    // px between drops in this lane
    float travel = uTime * speed + h2 * 7919.0;
    float n = floor((travel - along) / period);   // which drop of the lane this is
    float s = (travel - along) - n * period;      // distance behind that drop's head
    float exists = step(hash(vec2(lane, n)), 0.8);
    // When this drop set off (its head at along = 0): drops after the stop never fall.
    float start = (n * period - h2 * 7919.0) / speed;
    exists *= step(start, uStop);
    float len = 34.0 + 26.0 * hash(vec2(n, lane + 3.3));
    float centre = LANE * (0.2 + 0.6 * hash(vec2(n + 0.5, lane)));
    float d = abs(across - lane * LANE - centre);
    float line = clamp((0.6 - d) / px + 0.5, 0.0, 1.0);
    float body = step(s, len) * (1.0 - 0.45 * s / len);
    rain = exists * line * body * 0.9;
  }

  float a = max(water, rain);
  outColor = vec4(vec3(a), a);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export interface RainFrame {
  time: number;
  stop: number;
  surface: number;
  /** Surface offsets (CSS px), evenly spaced across the width; the first `columns` are used. */
  waves: Float32Array;
  columns: number;
  /** Redraw only from this y (CSS px) down; the rest of the canvas keeps what it shows. */
  from?: number;
}

export class RainCanvas {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private width = 1;
  private height = 1;
  private maxDpr: number;
  /** Resolution step for slow devices: 1, then 0.75 of the capped pixel ratio. */
  private quality = 1;
  private slowFrames = 0;
  private lastTime = 0;
  private lost = false;

  /** Null where WebGL2 isn't available (the hero then simply has no rain). */
  static create(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true, powerPreference: "low-power" });
    if (!gl) return null;
    try {
      return new RainCanvas(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
    this.maxDpr = cores <= 4 ? 1 : 1.5;
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) throw new Error("RainCanvas: shader setup failed");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("RainCanvas: link failed");
    gl.useProgram(program);
    for (const name of ["uRes", "uScale", "uTime", "uStop", "uSurface", "uWaves", "uCount"]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 0);
    canvas.addEventListener("webglcontextlost", this.handleLost);
  }

  private handleLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };

  get isLost() {
    return this.lost;
  }

  setSize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.applySize();
  }

  private applySize() {
    const scale = Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.quality;
    const w = Math.max(1, Math.round(this.width * scale));
    const h = Math.max(1, Math.round(this.height * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  draw(frame: RainFrame, now: number) {
    if (this.lost) return;
    // Long frames in a row: drop the resolution a step (thin streaks stay readable at 0.75).
    let full = false;
    if (this.lastTime && now) {
      const dt = now - this.lastTime;
      this.slowFrames = dt > 24 && dt < 200 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
      if (this.slowFrames > 40 && this.quality > 0.75) {
        this.quality = 0.75;
        this.slowFrames = 0;
        this.applySize();
        full = true;
      }
    }
    if (now) this.lastTime = now;
    const gl = this.gl;
    const u = this.uniforms;
    gl.uniform2f(u.uRes, this.width, this.height);
    gl.uniform1f(u.uScale, this.canvas.width / this.width);
    gl.uniform1f(u.uTime, frame.time);
    gl.uniform1f(u.uStop, frame.stop);
    gl.uniform1f(u.uSurface, frame.surface);
    gl.uniform1fv(u.uWaves, frame.waves);
    gl.uniform1i(u.uCount, Math.max(2, Math.min(WATER_COLUMNS, frame.columns)));
    // After the rain only the water's strip changes, so only it is redrawn (scissor).
    if (!full && frame.from !== undefined && frame.from > 0) {
      const top = Math.max(0, Math.floor(frame.from * (this.canvas.height / this.height)));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, this.canvas.width, Math.max(0, this.canvas.height - top));
    } else {
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Forget the frame timing (after a pause, so the gap doesn't count as a slow frame). */
  resetClock() {
    this.lastTime = 0;
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
