/**
 * The page transition's water (2026-12-13). One WebGL2 fragment shader draws a body of water in the
 * page's own colours rising up the screen and swallowing the old page: a live, rippling surface that is
 * U-shaped (the sides rise first), sloshes from side to side as it climbs, and carries a soft glow on its
 * rim. At progress 1 the whole screen is water; the CSS then fades the water away to show the new page.
 * Everything is procedural: per frame only a few uniforms change.
 * Driven by PageSweep.tsx, only while a page transition runs.
 */

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uRes;       // CSS px
uniform float uScale;    // device px per CSS px
uniform float uProgress; // 0 → 1, eased: how far the water has travelled
uniform float uTime;     // s since the transition started
uniform vec3 uWater;     // the page canvas colour
uniform vec3 uGlow;      // the rim colour (a little ink mixed into the canvas)
out vec4 outColor;

/** Small travelling waves plus a side-to-side slosh, strongest mid-rise. */
float ripple(float x, float u, float t, float energy) {
  float w = 9.0 * sin(x * 0.011 - t * 5.2)
          + 6.0 * sin(x * 0.023 + t * 3.7 + 1.3)
          + 3.5 * sin(x * 0.047 - t * 7.9 + 2.1);
  float slosh = 16.0 * sin(t * 4.4) * u;
  return (w + slosh) * energy;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale;
  float px = 1.0 / uScale;
  float H = uRes.y;
  float u = p.x / uRes.x * 2.0 - 1.0;          // -1 … 1 across the screen
  float depth = 0.35 * H;                       // how much lower the middle of the U sits
  float start = H + 24.0;
  // At the end the whole U, its waves and the halo above it have left through the top: all water.
  float end = -depth - 110.0;
  float base = mix(start, end, uProgress);      // the sides' height
  // Calmer as it settles at the top, so the last frames don't wobble over the finished cover.
  float energy = (0.55 + 0.75 * sin(3.14159 * clamp(uProgress, 0.0, 1.0))) * (1.0 - 0.6 * smoothstep(0.85, 1.0, uProgress));

  float lead = base + depth * (1.0 - u * u) + ripple(p.x, u, uTime, energy);

  float d = p.y - lead;                         // > 0 inside the water
  float body = clamp(d / px + 0.5, 0.0, 1.0);

  // Just under the surface the water carries the glow, fading into the plain canvas colour.
  vec3 color = mix(uGlow, uWater, smoothstep(0.0, 46.0, d));
  float alpha = body;

  // A thin bright line on the surface and a soft halo just above it, passing over the old page.
  float rim = exp(-(d * d) / 6.0) * 0.9;
  float halo = d < 0.0 ? 0.5 * exp(d / 26.0) : 0.0;
  float light = max(rim, halo);
  color = mix(color, uGlow, rim);
  alpha = max(alpha, light);

  outColor = vec4(color * alpha, alpha);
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

export interface SweepFrame {
  progress: number;
  time: number;
  water: [number, number, number];
  glow: [number, number, number];
}

export class SweepWater {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private width = 1;
  private height = 1;
  private lost = false;

  /** Null where WebGL2 isn't available (the transition then uses the CSS sweep). */
  static create(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true, powerPreference: "low-power" });
    if (!gl || gl.isContextLost()) return null;
    try {
      return new SweepWater(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) throw new Error("SweepWater: shader setup failed");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("SweepWater: link failed");
    gl.useProgram(program);
    for (const name of ["uRes", "uScale", "uProgress", "uTime", "uWater", "uGlow"]) {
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
    this.onLost?.();
  };

  /** Called once if the GPU drops the context. */
  onLost: (() => void) | null = null;

  get isLost() {
    return this.lost;
  }

  /** The water is soft, so one device pixel per CSS pixel at most is plenty. */
  setSize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const scale = Math.min(window.devicePixelRatio || 1, 1);
    const w = Math.max(1, Math.round(this.width * scale));
    const h = Math.max(1, Math.round(this.height * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  draw(frame: SweepFrame) {
    if (this.lost) return;
    const gl = this.gl;
    const u = this.uniforms;
    gl.uniform2f(u.uRes, this.width, this.height);
    gl.uniform1f(u.uScale, this.canvas.width / this.width);
    gl.uniform1f(u.uProgress, frame.progress);
    gl.uniform1f(u.uTime, frame.time);
    gl.uniform3fv(u.uWater, frame.water);
    gl.uniform3fv(u.uGlow, frame.glow);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  clear() {
    if (this.lost) return;
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.onLost = null;
  }

  /** For one-off use (the Home intro): also frees the GPU context. */
  dispose() {
    this.destroy();
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
