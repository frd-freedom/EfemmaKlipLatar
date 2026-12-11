/**
 * Perceptual RGB color distance (redmean approximation), returns 0..765.
 */
function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    ((512 + rMean) * dr * dr) / 256 +
      4 * dg * dg +
      ((767 - rMean) * db * db) / 256
  );
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  count: number;
}

/**
 * Sample dominant background colors from pixels that the AI already marked transparent.
 */
function sampleRemovedBackgroundClusters(
  cutout: Uint8ClampedArray,
  original: Uint8ClampedArray,
  width: number,
  height: number
): ColorCluster[] {
  const buckets = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 40000)));

  for (let y = 0; y < height; y += step) {
    const rowOff = y * width;
    for (let x = 0; x < width; x += step) {
      const idx = (rowOff + x) * 4;
      if (cutout[idx + 3] > 18) continue;
      const r = original[idx];
      const g = original[idx + 1];
      const b = original[idx + 2];
      // 4-bit quantized bin key
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
      } else {
        buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
      }
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((b) => ({
      r: b.rSum / b.count,
      g: b.gSum / b.count,
      b: b.bSum / b.count,
      count: b.count,
    }));
}

/**
 * Cleans faint semi-transparent background haze and background-colored cavities
 * connected to transparent edges or low-confidence regions.
 */
export function applyGapCleanup(
  cutout: Uint8ClampedArray,
  original: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): void {
  if (strength <= 0) return;

  const clusters = sampleRemovedBackgroundClusters(cutout, original, width, height);
  if (clusters.length === 0) return;

  const totalPx = width * height;
  // Tighter threshold at low strength, wider at higher strength
  const hazeDist = 28 + strength * 0.65;
  const cavityDist = 20 + strength * 0.55;
  const maxStepDiff = 18 + strength * 0.35;

  const minDistToBg = (r: number, g: number, b: number): number => {
    let best = 999;
    for (let c = 0; c < clusters.length; c++) {
      const cl = clusters[c];
      const d = colorDistance(r, g, b, cl.r, cl.g, cl.b);
      if (d < best) best = d;
    }
    return best;
  };

  // Pass 1: Dissolve faint background haze and halo pixels that match removed background
  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    const a = cutout[idx + 3];
    if (a === 0) continue;

    // Remove near-invisible haze floor
    if (a < 10 + strength * 0.25) {
      cutout[idx + 3] = 0;
      continue;
    }

    if (a < 210) {
      const d = minDistToBg(original[idx], original[idx + 1], original[idx + 2]);
      if (d < hazeDist) {
        const factor = Math.max(0, (d - hazeDist * 0.45) / (hazeDist * 0.55));
        cutout[idx + 3] = Math.round(a * factor * factor);
      }
    }
  }

  // Pass 2: Seed BFS from pixels touching transparent regions whose color matches
  // the outer removed background, cleanly carving trapped background pockets (e.g. arm gaps).
  if (strength >= 15) {
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;

    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const p = row + x;
        const idx = p * 4;
        const a = cutout[idx + 3];
        if (a === 0) continue;

        // Check if adjacent to a transparent pixel
        const touchesTransparent =
          cutout[(p - 1) * 4 + 3] < 24 ||
          cutout[(p + 1) * 4 + 3] < 24 ||
          cutout[(p - width) * 4 + 3] < 24 ||
          cutout[(p + width) * 4 + 3] < 24;

        if (!touchesTransparent) continue;

        const d = minDistToBg(original[idx], original[idx + 1], original[idx + 2]);
        if (d < cavityDist) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      }
    }

    const carved = new Uint8Array(totalPx);
    while (head < tail) {
      const p = queue[head++];
      const idx = p * 4;
      carved[p] = 1;
      cutout[idx + 3] = 0;

      const r0 = original[idx];
      const g0 = original[idx + 1];
      const b0 = original[idx + 2];
      const px = p % width;
      const py = (p - px) / width;

      const neighbors = [
        px > 0 ? p - 1 : -1,
        px < width - 1 ? p + 1 : -1,
        py > 0 ? p - width : -1,
        py < height - 1 ? p + width : -1,
      ];

      for (let k = 0; k < 4; k++) {
        const np = neighbors[k];
        if (np < 0 || visited[np]) continue;
        const nIdx = np * 4;
        if (cutout[nIdx + 3] === 0) continue;

        const nr = original[nIdx];
        const ng = original[nIdx + 1];
        const nb = original[nIdx + 2];

        const stepDiff = colorDistance(r0, g0, b0, nr, ng, nb);
        if (stepDiff > maxStepDiff) continue;

        const bgDist = minDistToBg(nr, ng, nb);
        if (bgDist < cavityDist) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
    }

    // Softly anti-alias 1px boundary around newly carved regions
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const p = row + x;
        if (carved[p]) continue;
        const idx = p * 4;
        if (cutout[idx + 3] < 40) continue;

        const adjCarved =
          carved[p - 1] + carved[p + 1] + carved[p - width] + carved[p + width];
        if (adjCarved > 0) {
          const d = minDistToBg(original[idx], original[idx + 1], original[idx + 2]);
          if (d < cavityDist * 1.45) {
            cutout[idx + 3] = Math.round(cutout[idx + 3] * (1 - adjCarved * 0.16));
          }
        }
      }
    }
  }
}

/**
 * 1-tap Magic Wand Flood-Fill Gap Eraser directly on the full-resolution canvas.
 * Erases a connected background cavity (such as the gap between an arm and torso)
 * while stopping crisply at sharp foreground edges and softening the 1px border.
 */
export function magicWandEraseGap(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  tolerance: number
): boolean {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sx >= width || sy < 0 || sy >= height) return false;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const seedPos = sy * width + sx;
  const seedIdx = seedPos * 4;

  // Nothing to erase if already transparent
  if (data[seedIdx + 3] < 8) return false;

  const seedR = data[seedIdx];
  const seedG = data[seedIdx + 1];
  const seedB = data[seedIdx + 2];

  const maxSeedDist = tolerance * 2.6;
  const maxNeighborDist = Math.max(22, tolerance * 1.35);

  const totalPx = width * height;
  const visited = new Uint8Array(totalPx);
  const erased = new Uint8Array(totalPx);
  const queue = new Int32Array(totalPx);
  let head = 0;
  let tail = 0;

  visited[seedPos] = 1;
  queue[tail++] = seedPos;

  let erasedCount = 0;

  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    erased[p] = 1;
    erasedCount++;

    const r0 = data[idx];
    const g0 = data[idx + 1];
    const b0 = data[idx + 2];
    const px = p % width;
    const py = (p - px) / width;

    const neighbors = [
      px > 0 ? p - 1 : -1,
      px < width - 1 ? p + 1 : -1,
      py > 0 ? p - width : -1,
      py < height - 1 ? p + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const np = neighbors[k];
      if (np < 0 || visited[np]) continue;
      const nIdx = np * 4;
      if (data[nIdx + 3] < 8) {
        visited[np] = 1;
        continue;
      }

      const nr = data[nIdx];
      const ng = data[nIdx + 1];
      const nb = data[nIdx + 2];

      const dSeed = colorDistance(seedR, seedG, seedB, nr, ng, nb);
      if (dSeed > maxSeedDist) continue;

      const dStep = colorDistance(r0, g0, b0, nr, ng, nb);
      if (dStep > maxNeighborDist) continue;

      visited[np] = 1;
      queue[tail++] = np;
    }
  }

  if (erasedCount === 0) return false;

  // Apply transparent alpha to erased region
  for (let p = 0; p < totalPx; p++) {
    if (erased[p]) {
      data[p * 4 + 3] = 0;
    }
  }

  // Feather 1px boundary around the erased gap for smooth studio edges
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const p = row + x;
      if (erased[p]) continue;
      const idx = p * 4;
      if (data[idx + 3] < 16) continue;
      const adj =
        erased[p - 1] + erased[p + 1] + erased[p - width] + erased[p + width];
      if (adj > 0) {
        const dSeed = colorDistance(seedR, seedG, seedB, data[idx], data[idx + 1], data[idx + 2]);
        if (dSeed < maxSeedDist * 1.55) {
          data[idx + 3] = Math.round(data[idx + 3] * (1 - adj * 0.2));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return true;
}
