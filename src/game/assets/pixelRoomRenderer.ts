/**
 * Original procedural isometric pixel-art diorama renderer for Poker Life: Zero to Legend.
 * Uses a consistent 2:1 isometric projection on a crisp pixel canvas (320x240 logical pixel space)
 * so every architectural layer (floor, walls, windows, curtains, sunbeams, furniture tiers,
 * aquarium, parcel, and multi-frame character) shares exact pixel density, warm golden-hour
 * lighting, and layered depth sorting.
 *
 * Asset provenance: 100% original code-generated pixel artwork; zero external URLs or copied sprites.
 */
import type Phaser from 'phaser';
import type { ActivityCategory, RoomSlotId } from '../../core/types';

export interface RoomSpriteSet {
  shell: string;
  bedT1: string;
  bedT2: string;
  decorT1: string;
  decorT2Frame0: string;
  decorT2Frame1: string;
  chairT1: string;
  chairT2: string;
  deskT1: string;
  deskT2: string;
  pcT1Off: string;
  pcT1On: string;
  pcT2Off: string;
  pcT2On: string;
  parcel: string;
  sunbeams: string;
  charIdle0: string;
  charIdle1: string;
  charStudy0: string;
  charStudy1: string;
  charRest0: string;
  charRest1: string;
  charWork0: string;
  charWork1: string;
  charEat0: string;
  charEat1: string;
}

export const ROOM_W = 320;
export const ROOM_H = 240;

// Isometric projection helper (center top vertex of floor diamond at ox, oy)
const ORIGIN_X = 160;
const ORIGIN_Y = 104;
const TILE_W = 14;
const TILE_H = 7;

export function isoToScreen(gx: number, gy: number, gz = 0): { x: number; y: number } {
  return {
    x: Math.round(ORIGIN_X + (gx - gy) * TILE_W),
    y: Math.round(ORIGIN_Y + (gx + gy) * TILE_H - gz),
  };
}

function makePixelCanvas(
  scene: Phaser.Scene,
  key: string,
  w = ROOM_W,
  h = ROOM_H,
  drawFn: (ctx: CanvasRenderingContext2D) => void,
): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  tex.refresh();
  return key;
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fill: string,
  stroke?: string,
) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
    else ctx.lineTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  w: number,
  d: number,
  h: number,
  colors: { top: string; left: string; right: string; outline?: string },
  zBase = 0,
) {
  const p0 = isoToScreen(gx, gy, zBase + h);
  const p1 = isoToScreen(gx + w, gy, zBase + h);
  const p2 = isoToScreen(gx + w, gy + d, zBase + h);
  const p3 = isoToScreen(gx, gy + d, zBase + h);

  const b1 = isoToScreen(gx + w, gy, zBase);
  const b2 = isoToScreen(gx + w, gy + d, zBase);
  const b3 = isoToScreen(gx, gy + d, zBase);

  const outline = colors.outline ?? '#18141E';

  // Left visible face (facing SW: p3 -> p2 -> b2 -> b3)
  fillPoly(
    ctx,
    [
      [p3.x, p3.y],
      [p2.x, p2.y],
      [b2.x, b2.y],
      [b3.x, b3.y],
    ],
    colors.left,
    outline,
  );

  // Right visible face (facing SE: p2 -> p1 -> b1 -> b2)
  fillPoly(
    ctx,
    [
      [p2.x, p2.y],
      [p1.x, p1.y],
      [b1.x, b1.y],
      [b2.x, b2.y],
    ],
    colors.right,
    outline,
  );

  // Top face
  fillPoly(
    ctx,
    [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
      [p3.x, p3.y],
    ],
    colors.top,
    outline,
  );
}

function drawRoomShell(ctx: CanvasRenderingContext2D) {
  const G = 8; // 8x8 isometric room grid
  const wallH = 82;

  const topCorner = isoToScreen(0, 0, 0);
  const rightCorner = isoToScreen(G, 0, 0);
  const bottomCorner = isoToScreen(G, G, 0);
  const leftCorner = isoToScreen(0, G, 0);

  const topWallT = isoToScreen(0, 0, wallH);
  const rightWallT = isoToScreen(G, 0, wallH);
  const leftWallT = isoToScreen(0, G, wallH);

  // Outer room thickness slab (cozy diorama cutout border)
  const slabDepth = 10;
  fillPoly(
    ctx,
    [
      [leftCorner.x, leftCorner.y],
      [bottomCorner.x, bottomCorner.y],
      [bottomCorner.x, bottomCorner.y + slabDepth],
      [leftCorner.x, leftCorner.y + slabDepth],
    ],
    '#241822',
    '#140E16',
  );
  fillPoly(
    ctx,
    [
      [bottomCorner.x, bottomCorner.y],
      [rightCorner.x, rightCorner.y],
      [rightCorner.x, rightCorner.y + slabDepth],
      [bottomCorner.x, bottomCorner.y + slabDepth],
    ],
    '#1B121B',
    '#140E16',
  );

  // Left wall (gy goes 0 -> G) — warm twilight slate indigo
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [leftWallT.x, leftWallT.y],
      [leftCorner.x, leftCorner.y],
      [topCorner.x, topCorner.y],
    ],
    '#34364E',
    '#191624',
  );
  // Subtle left wall top edge trim
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [leftWallT.x, leftWallT.y],
      [leftWallT.x - 5, leftWallT.y - 3],
      [topWallT.x, topWallT.y - 5],
    ],
    '#4C4F6E',
    '#191624',
  );

  // Right wall (gx goes 0 -> G) — deeper evening slate
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [rightWallT.x, rightWallT.y],
      [rightCorner.x, rightCorner.y],
      [topCorner.x, topCorner.y],
    ],
    '#292B40',
    '#191624',
  );
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [rightWallT.x, rightWallT.y],
      [rightWallT.x + 5, rightWallT.y - 3],
      [topWallT.x, topWallT.y - 5],
    ],
    '#3F425D',
    '#191624',
  );

  // Warm honey-cedar floorboards (individual isometric planks)
  for (let gx = 0; gx < G; gx++) {
    const a = isoToScreen(gx, 0, 0);
    const b = isoToScreen(gx + 1, 0, 0);
    const c = isoToScreen(gx + 1, G, 0);
    const d = isoToScreen(gx, G, 0);
    const tones = ['#B87247', '#C8814E', '#B16A40', '#D08C57'];
    fillPoly(
      ctx,
      [
        [a.x, a.y],
        [b.x, b.y],
        [c.x, c.y],
        [d.x, d.y],
      ],
      tones[gx % tones.length],
      '#7A4326',
    );
  }
  // Cross plank seams for authentic wood flooring
  ctx.strokeStyle = 'rgba(84, 42, 22, 0.45)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < G; gx++) {
    for (let gy = 2; gy < G; gy += 2) {
      const offset = gx % 2 === 0 ? 0 : 1;
      if (gy + offset >= G) continue;
      const p1 = isoToScreen(gx, gy + offset, 0);
      const p2 = isoToScreen(gx + 1, gy + offset, 0);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  // Cozy woven patterned rug in center-left of room
  const r0 = isoToScreen(1.4, 2.2, 0.5);
  const r1 = isoToScreen(5.6, 2.2, 0.5);
  const r2 = isoToScreen(5.6, 6.2, 0.5);
  const r3 = isoToScreen(1.4, 6.2, 0.5);
  fillPoly(
    ctx,
    [
      [r0.x, r0.y],
      [r1.x, r1.y],
      [r2.x, r2.y],
      [r3.x, r3.y],
    ],
    '#8E445A',
    '#5E2A3C',
  );
  // Inner rug trim & warm motif
  const ri0 = isoToScreen(1.85, 2.65, 0.5);
  const ri1 = isoToScreen(5.15, 2.65, 0.5);
  const ri2 = isoToScreen(5.15, 5.75, 0.5);
  const ri3 = isoToScreen(1.85, 5.75, 0.5);
  fillPoly(
    ctx,
    [
      [ri0.x, ri0.y],
      [ri1.x, ri1.y],
      [ri2.x, ri2.y],
      [ri3.x, ri3.y],
    ],
    '#C98B7C',
    '#743548',
  );
  const rm0 = isoToScreen(2.6, 3.4, 0.5);
  const rm1 = isoToScreen(4.4, 3.4, 0.5);
  const rm2 = isoToScreen(4.4, 5.0, 0.5);
  const rm3 = isoToScreen(2.6, 5.0, 0.5);
  fillPoly(
    ctx,
    [
      [rm0.x, rm0.y],
      [rm1.x, rm1.y],
      [rm2.x, rm2.y],
      [rm3.x, rm3.y],
    ],
    '#A45265',
    '#E8B899',
  );

  // LEFT WINDOW (golden hour sky + foliage + mullion bars + plum curtains)
  const lw0 = isoToScreen(0, 2.2, 66);
  const lw1 = isoToScreen(0, 5.0, 66);
  const lw2 = isoToScreen(0, 5.0, 24);
  const lw3 = isoToScreen(0, 2.2, 24);
  fillPoly(
    ctx,
    [
      [lw0.x, lw0.y],
      [lw1.x, lw1.y],
      [lw2.x, lw2.y],
      [lw3.x, lw3.y],
    ],
    '#FCE7B2',
    '#5C3626',
  );
  // Warm outside foliage silhouette
  const lf0 = isoToScreen(0, 3.6, 54);
  const lf1 = isoToScreen(0, 5.0, 52);
  const lf2 = isoToScreen(0, 5.0, 28);
  const lf3 = isoToScreen(0, 3.4, 32);
  fillPoly(
    ctx,
    [
      [lf0.x, lf0.y],
      [lf1.x, lf1.y],
      [lf2.x, lf2.y],
      [lf3.x, lf3.y],
    ],
    '#8FA87E',
  );
  // Window sill & frame crossbars
  const lMidT = isoToScreen(0, 3.6, 66);
  const lMidB = isoToScreen(0, 3.6, 24);
  ctx.strokeStyle = '#75472D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lMidT.x, lMidT.y);
  ctx.lineTo(lMidB.x, lMidB.y);
  ctx.stroke();
  // Plum curtains framing left window
  const lc1a = isoToScreen(0, 1.5, 70);
  const lc1b = isoToScreen(0, 2.4, 70);
  const lc1c = isoToScreen(0, 2.5, 16);
  const lc1d = isoToScreen(0, 1.5, 16);
  fillPoly(
    ctx,
    [
      [lc1a.x, lc1a.y],
      [lc1b.x, lc1b.y],
      [lc1c.x, lc1c.y],
      [lc1d.x, lc1d.y],
    ],
    '#743058',
    '#3B152C',
  );
  const lc2a = isoToScreen(0, 4.8, 70);
  const lc2b = isoToScreen(0, 5.7, 70);
  const lc2c = isoToScreen(0, 5.7, 16);
  const lc2d = isoToScreen(0, 4.7, 16);
  fillPoly(
    ctx,
    [
      [lc2a.x, lc2a.y],
      [lc2b.x, lc2b.y],
      [lc2c.x, lc2c.y],
      [lc2d.x, lc2d.y],
    ],
    '#743058',
    '#3B152C',
  );

  // RIGHT WINDOW (golden evening light + trees + plum curtains)
  const rw0 = isoToScreen(2.4, 0, 66);
  const rw1 = isoToScreen(5.2, 0, 66);
  const rw2 = isoToScreen(5.2, 0, 24);
  const rw3 = isoToScreen(2.4, 0, 24);
  fillPoly(
    ctx,
    [
      [rw0.x, rw0.y],
      [rw1.x, rw1.y],
      [rw2.x, rw2.y],
      [rw3.x, rw3.y],
    ],
    '#F9DFAA',
    '#5C3626',
  );
  const rf0 = isoToScreen(2.6, 0, 52);
  const rf1 = isoToScreen(4.3, 0, 48);
  const rf2 = isoToScreen(4.3, 0, 26);
  const rf3 = isoToScreen(2.5, 0, 26);
  fillPoly(
    ctx,
    [
      [rf0.x, rf0.y],
      [rf1.x, rf1.y],
      [rf2.x, rf2.y],
      [rf3.x, rf3.y],
    ],
    '#6E8A6E',
  );
  const rMidT = isoToScreen(3.8, 0, 66);
  const rMidB = isoToScreen(3.8, 0, 24);
  ctx.strokeStyle = '#75472D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rMidT.x, rMidT.y);
  ctx.lineTo(rMidB.x, rMidB.y);
  ctx.stroke();

  const rc1a = isoToScreen(1.7, 0, 70);
  const rc1b = isoToScreen(2.6, 0, 70);
  const rc1c = isoToScreen(2.6, 0, 16);
  const rc1d = isoToScreen(1.7, 0, 16);
  fillPoly(
    ctx,
    [
      [rc1a.x, rc1a.y],
      [rc1b.x, rc1b.y],
      [rc1c.x, rc1c.y],
      [rc1d.x, rc1d.y],
    ],
    '#66284D',
    '#321226',
  );

  // Small framed sunset artwork near the corner
  const art0 = isoToScreen(0.4, 0, 66);
  const art1 = isoToScreen(1.25, 0, 66);
  const art2 = isoToScreen(1.25, 0, 46);
  const art3 = isoToScreen(0.4, 0, 46);
  fillPoly(
    ctx,
    [
      [art0.x, art0.y],
      [art1.x, art1.y],
      [art2.x, art2.y],
      [art3.x, art3.y],
    ],
    '#9E4A52',
    '#3B2420',
  );
  ctx.fillStyle = '#F2B866';
  ctx.fillRect(Math.round((art0.x + art1.x) / 2) - 2, Math.round(art0.y + 6), 4, 4);

  // String fairy lights along upper-left wall
  ctx.strokeStyle = '#1E1A2A';
  ctx.lineWidth = 1;
  const sA = isoToScreen(0, 1.2, 76);
  const sB = isoToScreen(0, 3.8, 69);
  const sC = isoToScreen(0, 6.4, 75);
  ctx.beginPath();
  ctx.moveTo(sA.x, sA.y);
  ctx.quadraticCurveTo(sB.x, sB.y + 6, sC.x, sC.y);
  ctx.stroke();
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const lx = sA.x + (sC.x - sA.x) * t;
    const ly = sA.y + (sC.y - sA.y) * t + Math.sin(t * Math.PI) * 5;
    ctx.fillStyle = 'rgba(255, 224, 150, 0.35)';
    ctx.fillRect(Math.round(lx) - 2, Math.round(ly) - 2, 5, 5);
    ctx.fillStyle = '#FFF0C2';
    ctx.fillRect(Math.round(lx) - 1, Math.round(ly) - 1, 2, 2);
  }

  // Lush corner potted plant at (0.7, 0.7)
  drawIsoBox(ctx, 0.45, 0.45, 0.9, 0.9, 10, {
    top: '#8F5838',
    left: '#B46F48',
    right: '#844D30',
  });
  const plantBase = isoToScreen(0.9, 0.9, 10);
  const leaves: [number, number, string][] = [
    [-8, -14, '#3D6B4A'],
    [0, -22, '#4E875B'],
    [9, -15, '#3A6345'],
    [-11, -7, '#589464'],
    [10, -7, '#4A7F56'],
    [-3, -12, '#69A872'],
    [4, -18, '#5E9B68'],
    [0, -6, '#43744F'],
  ];
  for (const [dx, dy, color] of leaves) {
    ctx.fillStyle = '#1B2D20';
    ctx.fillRect(plantBase.x + dx - 5, plantBase.y + dy - 4, 10, 8);
    ctx.fillStyle = color;
    ctx.fillRect(plantBase.x + dx - 4, plantBase.y + dy - 3, 8, 6);
  }

  // Tall bookshelf on right wall at (6.0, 0.2)
  drawIsoBox(ctx, 6.0, 0.15, 1.5, 0.85, 56, {
    top: '#4A343E',
    left: '#3B2832',
    right: '#2B1D26',
  });
  // Colorful book spines on shelves
  const bookColors = ['#D95F59', '#E8A449', '#5B9BD5', '#4EA87E', '#C98B7C', '#9E6BB0'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const z = 8 + shelf * 12;
    for (let b = 0; b < 5; b++) {
      const p = isoToScreen(6.15 + b * 0.26, 1.0, z);
      ctx.fillStyle = bookColors[(shelf * 3 + b) % bookColors.length];
      ctx.fillRect(p.x - 1, p.y - 7, 3, 7);
    }
  }
  // Small potted trailing vine & plush on top of bookshelf
  const shelfTop = isoToScreen(6.4, 0.55, 56);
  ctx.fillStyle = '#4E875B';
  ctx.fillRect(shelfTop.x - 8, shelfTop.y - 5, 7, 8);
  ctx.fillStyle = '#69A872';
  ctx.fillRect(shelfTop.x - 10, shelfTop.y + 1, 5, 8);
  ctx.fillStyle = '#E8A449';
  ctx.fillRect(shelfTop.x + 2, shelfTop.y - 6, 7, 6);

  // Small round side coffee/meal table near left-center at (1.5, 3.1)
  drawIsoBox(ctx, 1.4, 3.0, 0.85, 0.85, 9, {
    top: '#8F5B4A',
    left: '#6E4235',
    right: '#543026',
  });
  const mug = isoToScreen(1.85, 3.4, 10);
  ctx.fillStyle = '#F5EFE6';
  ctx.fillRect(mug.x - 2, mug.y - 4, 4, 4);
}

function drawBed(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  if (tier === 1) {
    // Cozy fold-out sofa bed at (2.2, 0.4)
    drawIsoBox(ctx, 2.2, 0.35, 3.1, 1.45, 9, {
      top: '#E0AC82',
      left: '#C48A63',
      right: '#9E6947',
    });
    // Backrest cushions
    drawIsoBox(ctx, 2.2, 0.25, 3.1, 0.45, 19, {
      top: '#D49870',
      left: '#B77B55',
      right: '#8F5A3B',
    });
    // Accent pillow
    drawIsoBox(ctx, 2.4, 0.65, 0.75, 0.6, 5, {
      top: '#A45265',
      left: '#853D4F',
      right: '#692C3B',
    }, 9);
  } else {
    // Upgraded Cedar Cushioned Daybed (richer warm wood, deep emerald/gold blanket, dual pillows)
    drawIsoBox(ctx, 2.1, 0.3, 3.3, 1.6, 11, {
      top: '#3B6E5C',
      left: '#7D4A31',
      right: '#59321F',
    });
    // Headboard & backrest
    drawIsoBox(ctx, 2.1, 0.2, 3.3, 0.45, 22, {
      top: '#9C6242',
      left: '#7A492E',
      right: '#59331F',
    });
    // Folded warm amber quilt blanket
    drawIsoBox(ctx, 3.4, 0.45, 1.9, 1.4, 3, {
      top: '#E8A449',
      left: '#C48030',
      right: '#9B6020',
    }, 11);
    // Two plump cream pillows
    drawIsoBox(ctx, 2.3, 0.6, 0.9, 0.65, 6, {
      top: '#F5EFE6',
      left: '#D6C8B8',
      right: '#B5A594',
    }, 11);
  }
}

function drawDecor(ctx: CanvasRenderingContext2D, tier: 1 | 2, animFrame = 0) {
  // Stand along left wall at (0.3, 4.3)
  drawIsoBox(ctx, 0.2, 4.2, 1.1, 2.2, 16, {
    top: '#473342',
    left: '#362432',
    right: '#271925',
  });
  if (tier === 1) {
    // Modest stacked books + small succulent pot
    drawIsoBox(ctx, 0.4, 4.5, 0.7, 0.9, 5, {
      top: '#5B9BD5',
      left: '#3F76A8',
      right: '#2E5B85',
    }, 16);
    drawIsoBox(ctx, 0.45, 5.5, 0.6, 0.6, 6, {
      top: '#C47D4E',
      left: '#9E5F38',
      right: '#7A4627',
    }, 16);
    const pt = isoToScreen(0.75, 5.8, 22);
    ctx.fillStyle = '#4EA87E';
    ctx.fillRect(pt.x - 4, pt.y - 7, 8, 7);
    ctx.fillStyle = '#7FD4A6';
    ctx.fillRect(pt.x - 2, pt.y - 9, 4, 4);
  } else {
    // Illuminated Reef Aquarium! (Direct cozy upgrade inspired by reference)
    // Ambient teal glow aura on wall/stand
    const glow = isoToScreen(0.75, 5.3, 24);
    ctx.fillStyle = 'rgba(72, 198, 224, 0.16)';
    ctx.fillRect(glow.x - 26, glow.y - 18, 52, 34);

    // Water glass box
    drawIsoBox(ctx, 0.25, 4.3, 1.0, 2.0, 15, {
      top: '#7BE3F2',
      left: '#2E89B0',
      right: '#226C8F',
      outline: '#AEEEF7',
    }, 16);
    // Coral & gravel bottom
    const coral = isoToScreen(0.75, 5.2, 19);
    ctx.fillStyle = '#D96B59';
    ctx.fillRect(coral.x - 8, coral.y, 4, 4);
    ctx.fillStyle = '#4EA87E';
    ctx.fillRect(coral.x + 3, coral.y - 2, 4, 6);
    // Animated tiny orange & gold fish
    const fx = animFrame === 0 ? -5 : 2;
    ctx.fillStyle = '#F7A83B';
    ctx.fillRect(coral.x + fx, coral.y - 7, 4, 2);
    ctx.fillStyle = '#FFE49E';
    ctx.fillRect(coral.x - fx + 1, coral.y - 10, 3, 2);
    // Bubbles
    ctx.fillStyle = '#E8FDFF';
    ctx.fillRect(coral.x + 6, coral.y - (animFrame === 0 ? 6 : 11), 2, 2);
  }
}

function drawChair(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  // Chair behind desk at (3.6, 4.4)
  if (tier === 1) {
    // Simple swivel stool/chair
    const base = isoToScreen(4.1, 4.9, 0);
    ctx.fillStyle = '#24222D';
    ctx.fillRect(base.x - 7, base.y - 2, 14, 3);
    ctx.fillRect(base.x - 1, base.y - 8, 3, 7);
    drawIsoBox(ctx, 3.65, 4.45, 0.95, 0.95, 4, {
      top: '#5C6178',
      left: '#43475C',
      right: '#333647',
    }, 7);
    // Low backrest
    drawIsoBox(ctx, 3.6, 4.4, 0.3, 0.95, 13, {
      top: '#686D85',
      left: '#4D5269',
      right: '#3B3F52',
    }, 11);
  } else {
    // Upgraded Ergonomic Studio Chair with bronze frame & high contoured back
    const base = isoToScreen(4.1, 4.9, 0);
    ctx.fillStyle = '#1C1924';
    ctx.fillRect(base.x - 9, base.y - 2, 18, 3);
    ctx.fillStyle = '#C98A42';
    ctx.fillRect(base.x - 1, base.y - 9, 3, 8);
    drawIsoBox(ctx, 3.6, 4.4, 1.05, 1.05, 5, {
      top: '#445169',
      left: '#303A4D',
      right: '#222A38',
    }, 7);
    // High ergonomic backrest with warm amber trim
    drawIsoBox(ctx, 3.55, 4.35, 0.32, 1.05, 19, {
      top: '#E8A449',
      left: '#3B4861',
      right: '#283145',
    }, 12);
  }
}

function drawDesk(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  // Desk in front of character at (4.7, 3.9)
  const gx = tier === 1 ? 4.8 : 4.65;
  const gy = tier === 1 ? 3.9 : 3.65;
  const w = tier === 1 ? 1.35 : 1.55;
  const d = tier === 1 ? 2.4 : 2.8;

  // Desk legs
  const legs: [number, number][] = [
    [gx + 0.1, gy + 0.1],
    [gx + w - 0.15, gy + 0.1],
    [gx + 0.1, gy + d - 0.15],
    [gx + w - 0.15, gy + d - 0.15],
  ];
  ctx.fillStyle = tier === 1 ? '#291E26' : '#3B2318';
  for (const [lx, ly] of legs) {
    const bot = isoToScreen(lx, ly, 0);
    ctx.fillRect(bot.x - 1, bot.y - 16, 3, 16);
  }

  // Tabletop
  drawIsoBox(
    ctx,
    gx,
    gy,
    w,
    d,
    3,
    tier === 1
      ? { top: '#5D3C45', left: '#452B33', right: '#331E25' }
      : { top: '#8C5435', left: '#693B22', right: '#4D2916' },
    15,
  );

  // Warm glowing amber lava/desk lamp on top corner of desk!
  const lampPos = isoToScreen(gx + 0.75, gy + 0.45, 18);
  ctx.fillStyle = 'rgba(232, 146, 68, 0.25)';
  ctx.fillRect(lampPos.x - 10, lampPos.y - 16, 20, 18);
  ctx.fillStyle = '#D9D4CE';
  ctx.fillRect(lampPos.x - 2, lampPos.y - 3, 5, 3);
  ctx.fillStyle = '#E85D3B';
  ctx.fillRect(lampPos.x - 3, lampPos.y - 11, 7, 8);
  ctx.fillStyle = '#FFB64D';
  ctx.fillRect(lampPos.x - 2, lampPos.y - 10, 4, 5);
  ctx.fillStyle = '#FFF2B8';
  ctx.fillRect(lampPos.x - 1, lampPos.y - 9, 2, 2);

  // Study notebook on upgraded walnut desk
  if (tier === 2) {
    const nb = isoToScreen(gx + 0.6, gy + d - 0.55, 18);
    ctx.fillStyle = '#F5EFE6';
    ctx.fillRect(nb.x - 4, nb.y - 3, 7, 4);
    ctx.fillStyle = '#4EA87E';
    ctx.fillRect(nb.x - 3, nb.y - 2, 5, 1);
  }
}

function drawComputer(ctx: CanvasRenderingContext2D, tier: 1 | 2, screenActive: boolean) {
  const screenGlow = screenActive ? '#5B9BD5' : '#3C4254';
  const screenInner = screenActive ? '#9ED0FA' : '#4E566B';

  if (tier === 1) {
    // Single monitor facing character
    const stand = isoToScreen(5.45, 5.1, 18);
    ctx.fillStyle = '#252630';
    ctx.fillRect(stand.x - 3, stand.y - 5, 6, 5);
    drawIsoBox(ctx, 5.3, 4.55, 0.25, 1.2, 13, {
      top: '#606578',
      left: screenGlow,
      right: '#383B4A',
    }, 22);
    if (screenActive) {
      const gl = isoToScreen(5.2, 5.15, 28);
      ctx.fillStyle = 'rgba(91, 155, 213, 0.22)';
      ctx.fillRect(gl.x - 10, gl.y - 6, 14, 12);
    }
  } else {
    // Dual-Screen Study Rig! Two wide glowing monitors side-by-side
    const stand1 = isoToScreen(5.45, 4.7, 18);
    const stand2 = isoToScreen(5.45, 5.75, 18);
    ctx.fillStyle = '#1E202B';
    ctx.fillRect(stand1.x - 2, stand1.y - 5, 5, 5);
    ctx.fillRect(stand2.x - 2, stand2.y - 5, 5, 5);

    drawIsoBox(ctx, 5.25, 4.15, 0.24, 1.15, 14, {
      top: '#E8A449',
      left: screenActive ? '#4EA87E' : '#384152',
      right: '#2E3140',
    }, 22);
    drawIsoBox(ctx, 5.25, 5.35, 0.24, 1.15, 14, {
      top: '#E8A449',
      left: screenInner,
      right: '#2E3140',
    }, 22);
    if (screenActive) {
      const gl = isoToScreen(5.1, 5.2, 28);
      ctx.fillStyle = 'rgba(78, 168, 126, 0.2)';
      ctx.fillRect(gl.x - 12, gl.y - 10, 18, 18);
    }
  }
}

function drawParcel(ctx: CanvasRenderingContext2D) {
  // Cardboard delivery box sitting near front-left entryway (2.0, 6.4)
  drawIsoBox(ctx, 2.0, 6.2, 1.0, 1.0, 9, {
    top: '#D4A36A',
    left: '#B8844D',
    right: '#946537',
    outline: '#3D2614',
  });
  const top = isoToScreen(2.5, 6.7, 9);
  ctx.fillStyle = '#F5EFE6';
  ctx.fillRect(top.x - 3, top.y - 1, 6, 2);
}

function drawSunbeams(ctx: CanvasRenderingContext2D) {
  // Warm golden-hour diagonal sunlight shafts pouring from left window across rug & planks
  ctx.save();
  const wTop = isoToScreen(0, 2.2, 62);
  const wBot = isoToScreen(0, 5.0, 26);
  const f1 = isoToScreen(4.6, 3.0, 0);
  const f2 = isoToScreen(3.8, 7.2, 0);

  const grad = ctx.createLinearGradient(wTop.x, wTop.y, f2.x, f2.y);
  grad.addColorStop(0, 'rgba(255, 226, 158, 0.26)');
  grad.addColorStop(0.6, 'rgba(255, 206, 128, 0.14)');
  grad.addColorStop(1, 'rgba(255, 190, 110, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(wTop.x, wTop.y);
  ctx.lineTo(f1.x, f1.y);
  ctx.lineTo(f2.x, f2.y);
  ctx.lineTo(wBot.x, wBot.y);
  ctx.closePath();
  ctx.fill();

  // Warm sun patch on floorboards
  const p0 = isoToScreen(0.5, 3.6, 0);
  const p1 = isoToScreen(4.2, 3.6, 0);
  const p2 = isoToScreen(4.2, 6.8, 0);
  const p3 = isoToScreen(0.5, 6.8, 0);
  fillPoly(
    ctx,
    [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
      [p3.x, p3.y],
    ],
    'rgba(255, 212, 134, 0.16)',
  );
  ctx.restore();
}

function drawCharacterPixelSprite(
  ctx: CanvasRenderingContext2D,
  mode: 'idle' | 'study' | 'rest' | 'work' | 'eat',
  frame: 0 | 1,
) {
  const bob = frame === 1 ? -1 : 0;

  if (mode === 'rest') {
    // Lying comfortably on the sofa/bed at (3.6, 1.1)
    const p = isoToScreen(3.6, 1.15, 11);
    // Blanket / legs
    ctx.fillStyle = '#3B425C';
    ctx.fillRect(p.x - 10, p.y - 3, 18, 7);
    // Shirt torso
    ctx.fillStyle = '#5C82D6';
    ctx.fillRect(p.x - 12, p.y - 6, 10, 6);
    // Head on pillow
    ctx.fillStyle = '#24181A';
    ctx.fillRect(p.x - 18, p.y - 10, 8, 8);
    ctx.fillStyle = '#F2C6A0';
    ctx.fillRect(p.x - 16, p.y - 8, 5, 5);
    // Floating pixel Zzz
    ctx.fillStyle = '#F5EFE6';
    ctx.fillRect(p.x - 16, p.y - 16 + bob * 2, 4, 1);
    ctx.fillRect(p.x - 14, p.y - 15 + bob * 2, 2, 1);
    ctx.fillRect(p.x - 16, p.y - 14 + bob * 2, 4, 1);
    if (frame === 1) {
      ctx.fillStyle = 'rgba(245, 239, 230, 0.7)';
      ctx.fillRect(p.x - 10, p.y - 22, 3, 1);
      ctx.fillRect(p.x - 10, p.y - 20, 3, 1);
    }
    return;
  }

  if (mode === 'eat') {
    // Seated beside the cozy round coffee table at (2.3, 3.6)
    const p = isoToScreen(2.35, 3.65, 2);
    // Legs
    ctx.fillStyle = '#2A2736';
    ctx.fillRect(p.x - 5, p.y - 7, 10, 7);
    // Torso
    ctx.fillStyle = '#5C82D6';
    ctx.fillRect(p.x - 6, p.y - 17 + bob, 12, 11);
    // Head
    ctx.fillStyle = '#23171C';
    ctx.fillRect(p.x - 6, p.y - 28 + bob, 12, 11);
    ctx.fillStyle = '#F2C6A0';
    ctx.fillRect(p.x - 5, p.y - 24 + bob, 9, 7);
    // Eyes
    ctx.fillStyle = '#1C1418';
    ctx.fillRect(p.x - 3, p.y - 22 + bob, 2, 2);
    ctx.fillRect(p.x + 1, p.y - 22 + bob, 2, 2);
    // Steaming bowl in hands
    ctx.fillStyle = '#E8A449';
    ctx.fillRect(p.x - 10, p.y - 13, 6, 4);
    ctx.fillStyle = 'rgba(245, 239, 230, 0.8)';
    ctx.fillRect(p.x - 8, p.y - 17 + bob, 1, 3);
    ctx.fillRect(p.x - 6, p.y - 18 - bob, 1, 3);
    return;
  }

  if (mode === 'work') {
    // Standing near the front-right door/walkway with courier/barista vest & cap
    const p = isoToScreen(5.7, 6.3, 0);
    const stepX = frame === 1 ? 1 : -1;
    // Shadow
    ctx.fillStyle = 'rgba(20, 14, 22, 0.35)';
    ctx.fillRect(p.x - 7, p.y - 2, 14, 4);
    // Shoes & legs (walking/working motion)
    ctx.fillStyle = '#2A2736';
    ctx.fillRect(p.x - 4 + stepX, p.y - 10, 3, 9);
    ctx.fillRect(p.x + 1 - stepX, p.y - 10, 3, 9);
    // Warm amber work jacket/apron
    ctx.fillStyle = '#D98838';
    ctx.fillRect(p.x - 6, p.y - 21 + bob, 12, 12);
    ctx.fillStyle = '#4E6FB8';
    ctx.fillRect(p.x - 2, p.y - 21 + bob, 4, 10);
    // Head + courier cap
    ctx.fillStyle = '#23171C';
    ctx.fillRect(p.x - 6, p.y - 32 + bob, 12, 11);
    ctx.fillStyle = '#F2C6A0';
    ctx.fillRect(p.x - 4, p.y - 28 + bob, 9, 7);
    ctx.fillStyle = '#4EA87E';
    ctx.fillRect(p.x - 6, p.y - 33 + bob, 13, 4);
    // Eyes
    ctx.fillStyle = '#1C1418';
    ctx.fillRect(p.x - 2, p.y - 26 + bob, 2, 2);
    ctx.fillRect(p.x + 2, p.y - 26 + bob, 2, 2);
    return;
  }

  // Seated at desk (idle or study/compete) at (4.15, 4.95)
  const p = isoToScreen(4.15, 4.95, 7);
  // Legs under desk
  ctx.fillStyle = '#262333';
  ctx.fillRect(p.x - 3, p.y - 4, 9, 8);
  // Torso (blue tee inspired by cozy room ref)
  ctx.fillStyle = '#537CD6';
  ctx.fillRect(p.x - 6, p.y - 15 + bob, 12, 12);
  ctx.fillStyle = '#6E96ED';
  ctx.fillRect(p.x - 4, p.y - 14 + bob, 5, 6);
  // Arms reaching toward keyboard/desk
  ctx.fillStyle = '#F2C6A0';
  const handShift = mode === 'study' ? (frame === 1 ? 1 : -1) : 0;
  ctx.fillRect(p.x + 4, p.y - 10 + handShift, 6, 3);
  ctx.fillRect(p.x + 1, p.y - 7 - handShift, 5, 3);
  // Hair & head
  ctx.fillStyle = '#23171C';
  ctx.fillRect(p.x - 7, p.y - 27 + bob, 13, 13);
  ctx.fillStyle = '#3B262C';
  ctx.fillRect(p.x - 6, p.y - 26 + bob, 4, 6);
  // Face
  ctx.fillStyle = '#F2C6A0';
  ctx.fillRect(p.x - 3, p.y - 23 + bob, 9, 8);
  // Eyes (blink on idle frame 1, focused on study)
  ctx.fillStyle = '#1C1418';
  if (mode === 'idle' && frame === 1) {
    ctx.fillRect(p.x - 1, p.y - 20 + bob, 2, 1);
    ctx.fillRect(p.x + 3, p.y - 20 + bob, 2, 1);
  } else {
    ctx.fillRect(p.x - 1, p.y - 21 + bob, 2, 2);
    ctx.fillRect(p.x + 3, p.y - 21 + bob, 2, 2);
  }

  // Subtle floating study icon motes above desk when studying
  if (mode === 'study') {
    ctx.fillStyle = '#E8A449';
    ctx.fillRect(p.x + 10, p.y - 30 + (frame === 0 ? 0 : -2), 3, 3);
    ctx.fillStyle = '#9ED0FA';
    ctx.fillRect(p.x + 15, p.y - 25 + (frame === 0 ? -2 : 0), 2, 2);
  }
}

export function ensureRoomTextures(scene: Phaser.Scene): RoomSpriteSet {
  return {
    shell: makePixelCanvas(scene, 'pl_room_shell', ROOM_W, ROOM_H, drawRoomShell),
    bedT1: makePixelCanvas(scene, 'pl_bed_t1', ROOM_W, ROOM_H, (c) => drawBed(c, 1)),
    bedT2: makePixelCanvas(scene, 'pl_bed_t2', ROOM_W, ROOM_H, (c) => drawBed(c, 2)),
    decorT1: makePixelCanvas(scene, 'pl_decor_t1', ROOM_W, ROOM_H, (c) => drawDecor(c, 1, 0)),
    decorT2Frame0: makePixelCanvas(scene, 'pl_decor_t2_0', ROOM_W, ROOM_H, (c) => drawDecor(c, 2, 0)),
    decorT2Frame1: makePixelCanvas(scene, 'pl_decor_t2_1', ROOM_W, ROOM_H, (c) => drawDecor(c, 2, 1)),
    chairT1: makePixelCanvas(scene, 'pl_chair_t1', ROOM_W, ROOM_H, (c) => drawChair(c, 1)),
    chairT2: makePixelCanvas(scene, 'pl_chair_t2', ROOM_W, ROOM_H, (c) => drawChair(c, 2)),
    deskT1: makePixelCanvas(scene, 'pl_desk_t1', ROOM_W, ROOM_H, (c) => drawDesk(c, 1)),
    deskT2: makePixelCanvas(scene, 'pl_desk_t2', ROOM_W, ROOM_H, (c) => drawDesk(c, 2)),
    pcT1Off: makePixelCanvas(scene, 'pl_pc_t1_off', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, false)),
    pcT1On: makePixelCanvas(scene, 'pl_pc_t1_on', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, true)),
    pcT2Off: makePixelCanvas(scene, 'pl_pc_t2_off', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, false)),
    pcT2On: makePixelCanvas(scene, 'pl_pc_t2_on', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, true)),
    parcel: makePixelCanvas(scene, 'pl_parcel', ROOM_W, ROOM_H, drawParcel),
    sunbeams: makePixelCanvas(scene, 'pl_sunbeams', ROOM_W, ROOM_H, drawSunbeams),
    charIdle0: makePixelCanvas(scene, 'pl_char_idle_0', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'idle', 0)),
    charIdle1: makePixelCanvas(scene, 'pl_char_idle_1', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'idle', 1)),
    charStudy0: makePixelCanvas(scene, 'pl_char_study_0', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'study', 0)),
    charStudy1: makePixelCanvas(scene, 'pl_char_study_1', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'study', 1)),
    charRest0: makePixelCanvas(scene, 'pl_char_rest_0', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'rest', 0)),
    charRest1: makePixelCanvas(scene, 'pl_char_rest_1', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'rest', 1)),
    charWork0: makePixelCanvas(scene, 'pl_char_work_0', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'work', 0)),
    charWork1: makePixelCanvas(scene, 'pl_char_work_1', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'work', 1)),
    charEat0: makePixelCanvas(scene, 'pl_char_eat_0', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'eat', 0)),
    charEat1: makePixelCanvas(scene, 'pl_char_eat_1', ROOM_W, ROOM_H, (c) => drawCharacterPixelSprite(c, 'eat', 1)),
  };
}

export function resolveRoomSpriteKeys(
  sprites: RoomSpriteSet,
  installed: Record<RoomSlotId, string>,
  category: ActivityCategory | 'idle',
  animFrame: 0 | 1,
  hasOnlineComp: boolean,
) {
  const bedKey = installed.bed === 'bed_plush' ? sprites.bedT2 : sprites.bedT1;
  const decorKey =
    installed.decor === 'decor_aquarium'
      ? animFrame === 0
        ? sprites.decorT2Frame0
        : sprites.decorT2Frame1
      : sprites.decorT1;
  const chairKey = installed.chair === 'chair_ergo' ? sprites.chairT2 : sprites.chairT1;
  const deskKey = installed.desk === 'desk_walnut' ? sprites.deskT2 : sprites.deskT1;
  const screenActive = category === 'study' || hasOnlineComp;
  const pcKey =
    installed.computer === 'pc_dual_rig'
      ? screenActive
        ? sprites.pcT2On
        : sprites.pcT2Off
      : screenActive
        ? sprites.pcT1On
        : sprites.pcT1Off;

  let charKey = animFrame === 0 ? sprites.charIdle0 : sprites.charIdle1;
  if (category === 'study' || category === 'competition') {
    charKey = animFrame === 0 ? sprites.charStudy0 : sprites.charStudy1;
  } else if (category === 'rest') {
    charKey = animFrame === 0 ? sprites.charRest0 : sprites.charRest1;
  } else if (category === 'work') {
    charKey = animFrame === 0 ? sprites.charWork0 : sprites.charWork1;
  } else if (category === 'eat') {
    charKey = animFrame === 0 ? sprites.charEat0 : sprites.charEat1;
  }

  return { bedKey, decorKey, chairKey, deskKey, pcKey, charKey };
}
