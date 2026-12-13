/**
 * The "goo" pass for the About hero's liquid letters (GravityHold, user decisions 2026-12-14). Each frame
 * it takes the 2D letter canvas as a texture, blurs it a little at a lower resolution, and thresholds the
 * blur: where letters are close they fuse with liquid bridges, while a lone letter keeps its shape,
 * slightly rounded. A small wobble keeps the edges moving, like the Projects hero's liquid blob.
 * `goo` 0 means "no pass": the caller shows the crisp 2D canvas instead.
 */

const VERTEX = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/** Separable Gaussian on alpha (9 taps, linear sampling). */
const BLUR = `#version 300 es
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
  float w[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  float a = texture(uTex, vUv).a * w[0];
  for (int i = 1; i < 5; i++) {
    a += texture(uTex, vUv + uStep * float(i)).a * w[i];
    a += texture(uTex, vUv - uStep * float(i)).a * w[i];
  }
  outColor = vec4(a);
}`;

const COMPOSITE = `#version 300 es
precision mediump float;
uniform sampler2D uSharp;
uniform sampler2D uBlur;
uniform vec2 uRes;
uniform float uGoo;
uniform float uTime;
uniform vec3 uInk;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec2 p = vUv * uRes;
  // A slow wobble at the edges, stronger the gooier it is.
  vec2 wobble = vec2(sin(p.y * 0.045 + uTime * 2.6), cos(p.x * 0.04 + uTime * 2.1)) * 1.4 * uGoo / uRes;
  vec2 uv = vUv + wobble;
  vec4 sharp = texture(uSharp, uv);
  float blurred = texture(uBlur, uv).r;
  // The liquid shape: the blur, thresholded. Close letters fuse; lone strokes survive.
  float liquid = smoothstep(0.44, 0.62, blurred);
  float alpha = mix(sharp.a, max(sharp.a * 0.85, liquid), uGoo);
  vec3 colour = mix(uInk, sharp.rgb / max(sharp.a, 0.001), smoothstep(0.0, 0.35, sharp.a));
  outColor = vec4(colour * alpha, alpha);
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

function link(gl: WebGL2RenderingContext, fragmentSource: string) {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) throw new Error("GooText: shader setup failed");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("GooText: link failed");
  return program;
}

function texture(gl: WebGL2RenderingContext) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export interface GooFrame {
  /** 0 to 1: how liquid the letters are. */
  goo: number;
  time: number;
  /** The ink colour (0-1 RGB) for the liquid between letters. */
  ink: [number, number, number];
}

export class GooText {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly blur: WebGLProgram;
  private readonly composite: WebGLProgram;
  private readonly source: WebGLTexture | null;
  private readonly passes: { texture: WebGLTexture | null; buffer: WebGLFramebuffer | null }[] = [];
  private readonly blurStep: WebGLUniformLocation | null;
  private readonly u: Record<string, WebGLUniformLocation | null> = {};
  private width = 1;
  private height = 1;
  private blurWidth = 1;
  private blurHeight = 1;
  private lost = false;

  static create(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) return null;
    try {
      return new GooText(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    this.blur = link(gl, BLUR);
    this.composite = link(gl, COMPOSITE);
    this.blurStep = gl.getUniformLocation(this.blur, "uStep");
    gl.useProgram(this.blur);
    gl.uniform1i(gl.getUniformLocation(this.blur, "uTex"), 0);
    gl.useProgram(this.composite);
    for (const name of ["uRes", "uGoo", "uTime", "uInk"]) this.u[name] = gl.getUniformLocation(this.composite, name);
    gl.uniform1i(gl.getUniformLocation(this.composite, "uSharp"), 0);
    gl.uniform1i(gl.getUniformLocation(this.composite, "uBlur"), 1);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.source = texture(gl);
    for (let i = 0; i < 2; i += 1) {
      const tex = texture(gl);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.passes.push({ texture: tex, buffer: fbo });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.clearColor(0, 0, 0, 0);
    canvas.addEventListener("webglcontextlost", this.handleLost);
  }

  private handleLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    this.onLost?.();
  };

  onLost: (() => void) | null = null;

  get isLost() {
    return this.lost;
  }

  /**
   * Sizes the output (CSS px x pixel ratio) and the blur buffers (`blurScale` of the output: lower is
   * lighter; the blur is soft anyway).
   */
  setSize(width: number, height: number, ratio: number, blurScale: number) {
    if (this.lost) return;
    const gl = this.gl;
    this.width = width;
    this.height = height;
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const bw = Math.max(1, Math.round(w * blurScale));
    const bh = Math.max(1, Math.round(h * blurScale));
    if (bw !== this.blurWidth || bh !== this.blurHeight) {
      this.blurWidth = bw;
      this.blurHeight = bh;
      for (const pass of this.passes) {
        gl.bindTexture(gl.TEXTURE_2D, pass.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
    }
  }

  /** Runs the pass over `letters` (the 2D canvas, same CSS size). `radius` is the blur in CSS px. */
  draw(letters: HTMLCanvasElement, radius: number, frame: GooFrame) {
    if (this.lost) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters);

    // Blur: horizontal into pass 0, vertical into pass 1, at the blur resolution.
    const pxPerCss = this.blurWidth / this.width;
    const spacing = (radius * pxPerCss) / 4;
    gl.useProgram(this.blur);
    gl.viewport(0, 0, this.blurWidth, this.blurHeight);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.passes[0].buffer);
    gl.uniform2f(this.blurStep, spacing / this.blurWidth, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.passes[1].buffer);
    gl.bindTexture(gl.TEXTURE_2D, this.passes[0].texture);
    gl.uniform2f(this.blurStep, 0, spacing / this.blurHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Composite to the screen.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.composite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.passes[1].texture);
    gl.uniform2f(this.u.uRes, this.width, this.height);
    gl.uniform1f(this.u.uGoo, frame.goo);
    gl.uniform1f(this.u.uTime, frame.time);
    gl.uniform3fv(this.u.uInk, frame.ink);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Between uses: a 1x1 canvas and tiny buffers. */
  shrink() {
    if (this.lost) return;
    this.setSize(1, 1, 1, 1);
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    this.onLost = null;
  }
}
