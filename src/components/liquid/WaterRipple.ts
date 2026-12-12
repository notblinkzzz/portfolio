/**
 * Water for the Home portrait (2026-12-13): while a ripple runs, one WebGL2 shader redraws the photo seen
 * through a disturbed water surface. Each ring is a short train of crests travelling outward; the photo is
 * refracted by the surface's slope, crests catch a specular glint and troughs darken slightly. It also
 * draws what the page shows underneath (grey photo, colour where the flashlight or the ripple's colour
 * band is), because it covers the photo while it runs. The CSS filters of the canvases it replaces
 * (greyscale + contrast, saturate + contrast) are reproduced here.
 *
 * Per frame: ring uniforms and a small quarter-resolution colour mask. The photo uploads once per paint.
 * Returns null without WebGL2 (the CSS rings stay as the fallback).
 */

export const MAX_RINGS = 24;

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
#define MAX ${MAX_RINGS}
uniform vec2 uSize;
uniform float uScale;
uniform float uHeight;
uniform sampler2D uPhoto;
uniform sampler2D uMask;
uniform vec4 uRings[MAX];
uniform int uCount;
uniform vec3 uLight;
out vec4 outColor;

// Crest spacing (px) and the half-width of each ring's wave train.
// One broad swell (a long wavelength under a narrow envelope), not a train of crests.
const float K = 6.2831853 / 64.0;
const float W = 26.0;

float luminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 contrast(vec3 c, float k) { return (c - 0.5) * k + 0.5; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y) / uScale;
  float h = 0.0;
  vec2 slope = vec2(0.0);
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    vec4 ring = uRings[i];
    vec2 d = p - ring.xy;
    float dist = length(d) + 1e-3;
    float x = dist - ring.z;
    if (abs(x) > W * 3.0) continue;
    float env = exp(-(x * x) / (W * W));
    float wave = cos(x * K);
    h += ring.w * env * wave;
    float dh = ring.w * env * (-K * sin(x * K) - 2.0 * x / (W * W) * wave);
    slope += dh * d / dist;
  }

  // Refraction: the photo shifts against the surface slope, like looking through water.
  vec2 q = clamp(p - slope * 9.0, vec2(0.0), uSize);
  vec2 uv = q / uSize;
  vec3 photo = texture(uPhoto, uv).rgb;
  vec3 grey = clamp(contrast(vec3(luminance(photo)), 1.08), 0.0, 1.0);
  vec3 colour = clamp(contrast(mix(vec3(luminance(photo)), photo, 1.32), 1.03), 0.0, 1.0);
  float flash = uLight.z > 0.0 ? 1.0 - smoothstep(uLight.z * 0.55, uLight.z, length(q - uLight.xy)) : 0.0;
  float band = texture(uMask, uv).a;
  vec3 color = mix(grey, colour, clamp(max(flash, band), 0.0, 1.0));

  // Light on the surface: a soft glint on crests facing the light, slight shade in troughs.
  vec3 normal = normalize(vec3(-slope * 2.6, 1.0));
  vec3 light = normalize(vec3(-0.45, -0.55, 1.0));
  float glint = pow(max(dot(reflect(-light, normal), vec3(0.0, 0.0, 1.0)), 0.0), 90.0);
  float base = pow(max(dot(light, vec3(0.0, 0.0, 1.0)), 0.0), 1.0);
  float diffuse = dot(normal, light) - base;
  color = color * (1.0 + diffuse * 0.45) + vec3(glint) * 0.85 * clamp(length(slope) * 3.0, 0.0, 1.0);
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("WaterRipple shader:", gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

export class WaterRipple {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private program: WebGLProgram;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private photo: WebGLTexture | null;
  private mask: WebGLTexture | null;
  private width = 1;
  private height = 1;
  private lost = false;
  private hasPhoto = false;

  static create(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, antialias: false, alpha: false });
    if (!gl) return null;
    try {
      return new WaterRipple(canvas, gl);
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
    if (!vertex || !fragment || !program) throw new Error("WaterRipple: shader setup failed");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("WaterRipple: link failed");
    this.program = program;
    gl.useProgram(program);
    for (const name of ["uSize", "uScale", "uHeight", "uPhoto", "uMask", "uRings", "uCount", "uLight"]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    this.photo = this.makeTexture(0);
    this.mask = this.makeTexture(1);
    gl.uniform1i(this.uniforms.uPhoto, 0);
    gl.uniform1i(this.uniforms.uMask, 1);
    canvas.addEventListener("webglcontextlost", this.handleLost);
  }

  private makeTexture(unit: number) {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return texture;
  }

  private handleLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };

  get isLost() {
    return this.lost || this.gl.isContextLost();
  }

  get ready() {
    return this.hasPhoto && !this.isLost;
  }

  /** Matches the photo canvas: its CSS size and its backing-store size. */
  setSize(width: number, height: number, pixelWidth: number, pixelHeight: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    this.gl.viewport(0, 0, pixelWidth, pixelHeight);
  }

  /** Uploads the painted colour photo (once per paint). */
  setPhoto(source: TexImageSource) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.photo);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.hasPhoto = true;
  }

  /**
   * Uploads the colour-band mask straight from its pixel data (RGBA; alpha says how coloured each spot is).
   * From memory, not from a canvas: reading a canvas back for upload every frame stalled phones.
   */
  setMask(pixels: Uint8ClampedArray, width: number, height: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength));
  }

  /**
   * `rings` holds x, y, radius, amplitude per ring (CSS px); `light` is the flashlight's centre and
   * radius (px, radius 0 = off).
   */
  draw(rings: Float32Array, count: number, light: [number, number, number]) {
    if (this.isLost) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.uSize, this.width, this.height);
    gl.uniform1f(this.uniforms.uScale, this.canvas.width / this.width);
    gl.uniform1f(this.uniforms.uHeight, this.canvas.height);
    gl.uniform4fv(this.uniforms.uRings, rings);
    gl.uniform1i(this.uniforms.uCount, Math.min(count, MAX_RINGS));
    gl.uniform3f(this.uniforms.uLight, light[0], light[1], light[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.handleLost);
    const gl = this.gl;
    gl.deleteTexture(this.photo);
    gl.deleteTexture(this.mask);
    gl.deleteProgram(this.program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
