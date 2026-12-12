/**
 * A crisp matte of the portrait's backdrop: the plain grey studio wall (and the neutral edge extension),
 * found once by flood-filling from the photo's edges across pixels that are light-to-mid grey, nearly
 * colourless and close to their neighbour. The person (skin, hair, the black shirt) stops the fill, so
 * it is never part of the matte. Worked out at the photo's own resolution (capped), so the cut-out edge
 * is crisp; then it reaches a few pixels further into the soft shadow next to the person, so no dark rim
 * of wall is left around them.
 */
const MAX_SIDE = 1400;
/** Colourless enough to be the wall: max − min channel. */
const MAX_CHROMA = 14;
/** The wall's brightness range (0–255): the shirt and hair are far darker. */
const MIN_LUMA = 80;
const MAX_LUMA = 240;
/** Largest step in brightness between neighbouring wall pixels. */
const MAX_STEP = 7;
/** The shadow rim: greyish pixels down to this brightness are taken in, this far (px at 1000px wide). */
const RIM_CHROMA = 22;
const RIM_MIN_LUMA = 45;
const RIM_REACH = 4;

export function backdropMatte(source: CanvasImageSource & { width: number; height: number }) {
  if (!source.width || !source.height) return null;
  const fit = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * fit));
  const height = Math.max(1, Math.round(source.height * fit));
  const sample = document.createElement("canvas");
  sample.width = width;
  sample.height = height;
  const context = sample.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;

  const count = width * height;
  const luma = new Float32Array(count);
  const wallLike = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    wallLike[i] = chroma <= MAX_CHROMA && luma[i] >= MIN_LUMA && luma[i] <= MAX_LUMA ? 1 : 0;
  }

  // Flood fill from every edge pixel that looks like the wall.
  const wall = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  const seed = (index: number) => {
    if (wallLike[index] && !wall[index]) {
      wall[index] = 1;
      queue[tail++] = index;
    }
  };
  for (let x = 0; x < width; x += 1) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    seed(y * width);
    seed(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index - x) / width;
    const visit = (next: number) => {
      if (!wall[next] && wallLike[next] && Math.abs(luma[next] - luma[index]) <= MAX_STEP) {
        wall[next] = 1;
        queue[tail++] = next;
      }
    };
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (y > 0) visit(index - width);
    if (y < height - 1) visit(index + width);
  }

  // Take in the shadow rim beside the person: still-greyish pixels touching the wall, a few px deep.
  const rimLike = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    rimLike[i] = Math.max(r, g, b) - Math.min(r, g, b) <= RIM_CHROMA && luma[i] >= RIM_MIN_LUMA ? 1 : 0;
  }
  const reach = Math.max(1, Math.round((RIM_REACH * width) / 1000));
  for (let pass = 0; pass < reach; pass += 1) {
    const grow: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (wall[i] || !rimLike[i]) continue;
      const x = i % width;
      if ((x > 0 && wall[i - 1]) || (x < width - 1 && wall[i + 1]) || (i >= width && wall[i - width]) || (i < count - width && wall[i + width])) grow.push(i);
    }
    grow.forEach((i) => (wall[i] = 1));
  }

  const matte = context.createImageData(width, height);
  for (let i = 0; i < count; i += 1) matte.data[i * 4 + 3] = wall[i] ? 255 : 0;
  context.putImageData(matte, 0, 0);
  return sample;
}
