#!/usr/bin/env node
/**
 * Deterministic pixel-art sprite slicer, edge flood-fill chroma-keyer, halo despiller,
 * tight cropper, and manifest generator for Poker Life: Zero to Legend.
 *
 * Uses ImageMagick `convert` for JPEG->PNG decoding and nearest-neighbor scaling,
 * and `pngjs` for exact RGBA flood-fill transparency + halo removal + alpha verification.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'src', 'assets', 'images');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'sprites');
fs.mkdirSync(OUT_DIR, { recursive: true });

function findLatestRaw(prefix) {
  const files = fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png)$/i.test(f))
    .sort();
  if (files.length === 0) {
    throw new Error(`Missing raw image matching prefix "${prefix}" in ${RAW_DIR}`);
  }
  return path.join(RAW_DIR, files[files.length - 1]);
}

function loadPngViaConvert(inputPath) {
  const tmp = path.join(os.tmpdir(), `pl_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
  try {
    execFileSync('convert', [inputPath, 'PNG32:' + tmp]);
    const buf = fs.readFileSync(tmp);
    return PNG.sync.read(buf);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

function cropPng(src, x0, y0, w, h) {
  const dst = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = ((y0 + y) * src.width + (x0 + x)) * 4;
      const di = (y * w + x) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = src.data[si + 3];
    }
  }
  return dst;
}

function flipHorizontal(src) {
  const dst = new PNG({ width: src.width, height: src.height });
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const si = (y * src.width + (src.width - 1 - x)) * 4;
      const di = (y * src.width + x) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = src.data[si + 3];
    }
  }
  return dst;
}

/**
 * Flood-fills chroma background from the outer border (never eating interior object pixels),
 * then performs 1-pass border halo cleanup so JPEG compression fringes disappear cleanly.
 */
function chromaKeyFloodFill(png, mode) {
  const { width, height, data } = png;
  const visited = new Uint8Array(width * height);

  const isKeyPixel = (r, g, b) => {
    if (mode === 'green') {
      return g > 145 && g - r > 55 && g - b > 55;
    }
    // magenta #FF00FF with JPEG tolerance
    return r > 140 && b > 140 && g < 120 && r - g > 55 && b - g > 55;
  };

  const isFringePixel = (r, g, b) => {
    if (mode === 'green') {
      return g > 95 && g - r > 28 && g - b > 28;
    }
    return r > 90 && b > 90 && r - g > 28 && b - g > 28;
  };

  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const enqueue = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (isKeyPixel(data[o], data[o + 1], data[o + 2])) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const o = idx * 4;
    data[o + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < width) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < height) enqueue(x, y + 1);
  }

  // Also clear enclosed magenta holes (e.g. between chair legs) that strongly match pure magenta
  if (mode === 'magenta') {
    for (let i = 0; i < width * height; i++) {
      if (visited[i]) continue;
      const o = i * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (r > 185 && b > 185 && g < 85 && Math.abs(r - b) < 55) {
        data[o + 3] = 0;
        visited[i] = 1;
      }
    }
  }

  // 2 passes of fringe cleanup + despill on opaque pixels adjacent to transparent background
  for (let pass = 0; pass < 2; pass++) {
    const toClear = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const o = idx * 4;
        if (data[o + 3] === 0) continue;
        let touchesAlpha = false;
        for (let dy = -1; dy <= 1 && !touchesAlpha; dy++) {
          for (let dx = -1; dx <= 1 && !touchesAlpha; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            if (data[(ny * width + nx) * 4 + 3] === 0) touchesAlpha = true;
          }
        }
        if (!touchesAlpha) continue;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        if (isFringePixel(r, g, b)) {
          toClear.push(idx);
        } else if (mode === 'magenta' && r > g + 18 && b > g + 18) {
          // Despill subtle magenta tint on dark outline edge
          const avg = Math.min(r, b);
          data[o] = Math.min(r, Math.round((r + g) * 0.5));
          data[o + 2] = Math.min(b, Math.round((avg + g) * 0.5));
        } else if (mode === 'green' && g > r + 18 && g > b + 18) {
          data[o + 1] = Math.round((r + b) * 0.5);
        }
      }
    }
    for (const idx of toClear) {
      data[idx * 4 + 3] = 0;
    }
  }

  return png;
}

function trimTransparent(png, pad = 2) {
  const { width, height, data } = png;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error('Trim found empty transparent sprite');
  }
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width - 1, maxX + pad);
  const y1 = Math.min(height - 1, maxY + pad);
  return cropPng(png, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function writeAndResizePng(png, outFile, targetWidth, targetHeight = null, crispFilter = 'Point') {
  const tmp = path.join(os.tmpdir(), `pl_out_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
  try {
    fs.writeFileSync(tmp, PNG.sync.write(png));
    const args = [tmp, '-filter', crispFilter];
    if (targetWidth && targetHeight) {
      args.push('-resize', `${targetWidth}x${targetHeight}!`);
    } else if (targetWidth) {
      args.push('-resize', `${targetWidth}x`);
    }
    args.push('PNG32:' + outFile);
    execFileSync('convert', args);
    const written = PNG.sync.read(fs.readFileSync(outFile));
    let transparentPixels = 0;
    for (let i = 0; i < written.width * written.height; i++) {
      if (written.data[i * 4 + 3] === 0) transparentPixels++;
    }
    return {
      width: written.width,
      height: written.height,
      transparentRatio: Number((transparentPixels / (written.width * written.height)).toFixed(3)),
    };
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

const manifestEntries = [];

// 1. Room Shell Isometric (fits comfortably inside 576x448 logical canvas)
{
  const raw = loadPngViaConvert(findLatestRaw('room_shell_isometric'));
  chromaKeyFloodFill(raw, 'green');
  const trimmed = trimTransparent(raw, 4);
  const outPath = path.join(OUT_DIR, 'room_shell.png');
  const info = writeAndResizePng(trimmed, outPath, 496, null, 'Point');
  manifestEntries.push({
    id: 'room_shell',
    slot: 'shell',
    tier: 0,
    path: '/assets/sprites/room_shell.png',
    ...info,
    anchorX: 0.5,
    anchorY: 0.5,
    depth: 10,
    provenance: 'original-build-time-pixel-art-png',
  });
}

// 2. Starter Furniture Sheet (3x2)
{
  const raw = loadPngViaConvert(findLatestRaw('furniture_starter_sheet'));
  const cw = Math.floor(raw.width / 3);
  const ch = Math.floor(raw.height / 2);
  const specs = [
    // flip bed_t1 horizontally so it sits parallel to the back-right window wall like bed_t2
    { col: 0, row: 0, id: 'bed_t1', slot: 'bed', tier: 1, flip: true, targetW: 130, depth: 22 },
    { col: 1, row: 0, id: 'desk_t1', slot: 'desk', tier: 1, flip: false, targetW: 112, depth: 44 },
    { col: 2, row: 0, id: 'chair_t1', slot: 'chair', tier: 1, flip: false, targetW: 56, depth: 32 },
    // flip pc_t1 horizontally so its screen faces top-left toward the seated protagonist
    { col: 0, row: 1, id: 'pc_t1', slot: 'computer', tier: 1, flip: true, targetW: 52, depth: 50 },
    { col: 1, row: 1, id: 'decor_t1', slot: 'decor', tier: 1, flip: false, targetW: 72, depth: 26 },
    { col: 2, row: 1, id: 'parcel_box', slot: 'parcel', tier: 0, flip: false, targetW: 40, depth: 56 },
  ];
  for (const s of specs) {
    let cell = cropPng(raw, s.col * cw, s.row * ch, cw, ch);
    chromaKeyFloodFill(cell, 'magenta');
    cell = trimTransparent(cell, 2);
    if (s.flip) cell = flipHorizontal(cell);
    const outPath = path.join(OUT_DIR, `${s.id}.png`);
    const info = writeAndResizePng(cell, outPath, s.targetW, null, 'Point');
    manifestEntries.push({
      id: s.id,
      slot: s.slot,
      tier: s.tier,
      path: `/assets/sprites/${s.id}.png`,
      ...info,
      anchorX: 0.5,
      anchorY: 0.82,
      depth: s.depth,
      provenance: 'original-build-time-pixel-art-png',
    });
  }
}

// 3. Upgrade Furniture Sheet (3x2)
{
  const raw = loadPngViaConvert(findLatestRaw('furniture_upgrade_sheet'));
  const cw = Math.floor(raw.width / 3);
  const ch = Math.floor(raw.height / 2);
  const specs = [
    { col: 0, row: 0, id: 'bed_t2', slot: 'bed', tier: 2, flip: false, targetW: 140, depth: 22 },
    // flip desk_t2 so its long edge matches desk_t1 (`/`)
    { col: 1, row: 0, id: 'desk_t2', slot: 'desk', tier: 2, flip: true, targetW: 126, depth: 44 },
    // flip chair_t2 so it faces bottom-right toward the desk like chair_t1
    { col: 2, row: 0, id: 'chair_t2', slot: 'chair', tier: 2, flip: true, targetW: 62, depth: 32 },
    { col: 0, row: 1, id: 'pc_t2', slot: 'computer', tier: 2, flip: false, targetW: 68, depth: 50 },
    { col: 1, row: 1, id: 'decor_t2', slot: 'decor', tier: 2, flip: false, targetW: 90, depth: 26 },
    { col: 2, row: 1, id: 'decor_t3', slot: 'decor', tier: 3, flip: true, targetW: 88, depth: 26 },
  ];
  for (const s of specs) {
    let cell = cropPng(raw, s.col * cw, s.row * ch, cw, ch);
    chromaKeyFloodFill(cell, 'magenta');
    cell = trimTransparent(cell, 2);
    if (s.flip) cell = flipHorizontal(cell);
    const outPath = path.join(OUT_DIR, `${s.id}.png`);
    const info = writeAndResizePng(cell, outPath, s.targetW, null, 'Point');
    manifestEntries.push({
      id: s.id,
      slot: s.slot,
      tier: s.tier,
      path: `/assets/sprites/${s.id}.png`,
      ...info,
      anchorX: 0.5,
      anchorY: 0.82,
      depth: s.depth,
      provenance: 'original-build-time-pixel-art-png',
    });
  }
}

// 4. Protagonist Poses Sheet (2x2)
{
  const raw = loadPngViaConvert(findLatestRaw('protagonist_poses_sheet'));
  const cw = Math.floor(raw.width / 2);
  const ch = Math.floor(raw.height / 2);
  const specs = [
    { col: 0, row: 0, id: 'hero_idle', slot: 'hero', tier: 0, flip: false, targetW: 60, depth: 38 },
    // flip hero_study so Alex leans & types facing bottom-right toward the desk
    { col: 1, row: 0, id: 'hero_study', slot: 'hero', tier: 0, flip: true, targetW: 58, depth: 38 },
    { col: 0, row: 1, id: 'hero_rest', slot: 'hero', tier: 0, flip: false, targetW: 78, depth: 28 },
    { col: 1, row: 1, id: 'hero_eat', slot: 'hero', tier: 0, flip: false, targetW: 64, depth: 38 },
  ];
  for (const s of specs) {
    let cell = cropPng(raw, s.col * cw, s.row * ch, cw, ch);
    chromaKeyFloodFill(cell, 'magenta');
    cell = trimTransparent(cell, 2);
    if (s.flip) cell = flipHorizontal(cell);
    const outPath = path.join(OUT_DIR, `${s.id}.png`);
    const info = writeAndResizePng(cell, outPath, s.targetW, null, 'Point');
    manifestEntries.push({
      id: s.id,
      slot: s.slot,
      tier: s.tier,
      path: `/assets/sprites/${s.id}.png`,
      ...info,
      anchorX: 0.5,
      anchorY: 0.85,
      depth: s.depth,
      provenance: 'original-build-time-pixel-art-png',
    });
  }
}

// 5. Off-Home Vignettes Sheet (2x2)
{
  const raw = loadPngViaConvert(findLatestRaw('offhome_vignettes_sheet'));
  const cw = Math.floor(raw.width / 2);
  const ch = Math.floor(raw.height / 2);
  const inset = 10;
  const specs = [
    { col: 0, row: 0, id: 'vignette_courier' },
    { col: 1, row: 0, id: 'vignette_barista' },
    { col: 0, row: 1, id: 'vignette_office' },
    { col: 1, row: 1, id: 'vignette_live_club' },
  ];
  for (const s of specs) {
    const cell = cropPng(
      raw,
      s.col * cw + inset,
      s.row * ch + inset,
      cw - inset * 2,
      ch - inset * 2,
    );
    const outPath = path.join(OUT_DIR, `${s.id}.png`);
    const info = writeAndResizePng(cell, outPath, 460, 344, 'Point');
    manifestEntries.push({
      id: s.id,
      slot: 'vignette',
      tier: 0,
      path: `/assets/sprites/${s.id}.png`,
      ...info,
      anchorX: 0.5,
      anchorY: 0.5,
      depth: 80,
      provenance: 'original-build-time-pixel-art-png',
    });
  }
}

// 6. Smalltown Character Portraits Sheet (4x2)
{
  const raw = loadPngViaConvert(findLatestRaw('smalltown_portraits_sheet'));
  const cw = Math.floor(raw.width / 4);
  const ch = Math.floor(raw.height / 2);
  const specs = [
    { col: 0, row: 0, id: 'portrait_hero' },
    { col: 1, row: 0, id: 'portrait_npc_maya' },
    { col: 2, row: 0, id: 'portrait_npc_arthur' },
    { col: 3, row: 0, id: 'portrait_npc_diego' },
    { col: 0, row: 1, id: 'portrait_npc_nina' },
    { col: 1, row: 1, id: 'portrait_npc_frank' },
    { col: 2, row: 1, id: 'portrait_npc_sal' },
    { col: 3, row: 1, id: 'portrait_npc_clara' },
  ];
  for (const s of specs) {
    // Center-square crop inside each 4x2 portrait cell
    const side = Math.min(cw, ch) - 12;
    const x0 = s.col * cw + Math.floor((cw - side) / 2);
    const y0 = s.row * ch + Math.floor((ch - side) / 2);
    const cell = cropPng(raw, x0, y0, side, side);
    const outPath = path.join(OUT_DIR, `${s.id}.png`);
    const info = writeAndResizePng(cell, outPath, 128, 128, 'Point');
    manifestEntries.push({
      id: s.id,
      slot: 'portrait',
      tier: 0,
      path: `/assets/sprites/${s.id}.png`,
      ...info,
      anchorX: 0.5,
      anchorY: 0.5,
      depth: 0,
      provenance: 'original-build-time-pixel-art-png',
    });
  }
}

const manifestPath = path.join(OUT_DIR, 'manifest.json');
fs.writeFileSync(
  manifestPath,
  JSON.stringify(
    {
      version: '2.0.0',
      logicalStage: { width: 576, height: 448 },
      rendering: 'pixelArt:true (nearest-neighbor)',
      provenance:
        'Original build-time generated 16-bit cozy twilight pixel-art sheets, flood-fill chroma-keyed and sliced into verified local RGBA PNGs. Zero runtime generative APIs.',
      sprites: manifestEntries,
    },
    null,
    2,
  ) + '\n',
);

console.log(`Processed ${manifestEntries.length} local PNG sprites -> ${OUT_DIR}`);
for (const e of manifestEntries) {
  console.log(
    `  - ${e.id.padEnd(20)} ${String(e.width).padStart(3)}x${String(e.height).padEnd(3)} alpha=${(e.transparentRatio * 100).toFixed(1)}%  ${e.path}`,
  );
}
