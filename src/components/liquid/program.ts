/**
 * Compiles and links one WebGL2 program, shared by every liquid effect. Only the finished link is checked:
 * asking after each shader makes the page wait for each compile in turn, while this way the browser
 * compiles both at once. Throws when it fails, so each effect falls back as it would without WebGL2.
 */
export function createProgram(
  gl: WebGL2RenderingContext,
  name: string,
  vertexSource: string,
  fragmentSource: string,
  /** Runs before the link (e.g. to bind attribute locations). */
  beforeLink?: (program: WebGLProgram) => void,
) {
  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!program || !shader) throw new Error(`${name}: shader setup failed`);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  beforeLink?.(program);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) {
      const log = [gl.getProgramInfoLog(program), ...shaders.map((shader) => gl.getShaderInfoLog(shader))];
      console.warn(`${name} shader:`, log.filter(Boolean).join("\n"));
    }
    throw new Error(`${name}: link failed`);
  }
  // The linked program keeps what it needs.
  shaders.forEach((shader) => gl.deleteShader(shader));
  return program;
}
