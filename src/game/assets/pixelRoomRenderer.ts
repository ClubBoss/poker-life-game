/**
 * Original procedural isometric pixel-art diorama renderer for Poker Life: Zero to Legend.
 * Built on a crisp 288x224 logical pixel canvas with 2:1 isometric projection, Bayer dithering,
 * contact shadows, multi-pane golden-hour lighting, visibly distinct Tier 1 / Tier 2 furniture,
 * 4-frame hand-crafted pixel-art character sprites, animated reef aquarium, and diegetic off-home
 * vignettes when the hero is working a shift or playing at a live Smalltown poker club.
 *
 * Asset provenance: 100% original code-authored pixel art; zero external URLs or copied sprites.
 */
import type Phaser from 'phaser';
import type { ActivityCategory, RoomSlotId } from '../../core/types';

export interface RoomSpriteSet {
  shell: string;
  bedT1: string;
  bedT2: string;
  decorT1: string;
  decorT2: [string, string, string, string];
  chairT1: string;
  chairT2: string;
  deskT1: string;
  deskT2: string;
  pcT1Off: string;
  pcT1Study: [string, string];
  pcT1Poker: [string, string];
  pcT2Off: string;
  pcT2Study: [string, string];
  pcT2Poker: [string, string];
  parcel: string;
  sunbeams: string;
  eveningTint: string;
  charIdle: [string, string, string, string];
  charStudy: [string, string, string, string];
  charRest: [string, string, string, string];
  charEat: [string, string, string, string];
  vignetteCourier: [string, string, string, string];
  vignetteBarista: [string, string, string, string];
  vignetteLiveClub: [string, string, string, string];
}

export const ROOM_W = 288;
export const ROOM_H = 224;

// Tighter, heroic framing so the isometric room commands the mobile viewport
const ORIGIN_X = 144;
const ORIGIN_Y = 92;
const TILE_W = 15;
const TILE_H = 7.5;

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

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelMatrix(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rows: string[],
  palette: Record<string, string>,
  scale = 1,
) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]!;
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]!;
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(ox + c * scale), Math.round(oy + r * scale), scale, scale);
    }
  }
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

/**
 * Adds crisp 2x2 Bayer checkerboard dithering inside a clipped polygon for genuine pixel-art shading.
 */
function ditherPoly(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  dotColor: string,
  step = 2,
  offset = 0,
) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(Math.round(x), Math.round(y));
    else ctx.lineTo(Math.round(x), Math.round(y));
  });
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = dotColor;
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y += step) {
    const rowParity = Math.floor(y / step) % 2;
    for (let x = Math.floor(minX); x <= Math.ceil(maxX); x += step * 2) {
      ctx.fillRect(x + (rowParity ? step : 0) + offset, y, 1, 1);
    }
  }
  ctx.restore();
}

function drawIsoShadow(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  w: number,
  d: number,
  alpha = 0.28,
) {
  const s0 = isoToScreen(gx - 0.1, gy - 0.1, 0);
  const s1 = isoToScreen(gx + w + 0.14, gy - 0.08, 0);
  const s2 = isoToScreen(gx + w + 0.18, gy + d + 0.14, 0);
  const s3 = isoToScreen(gx - 0.08, gy + d + 0.14, 0);
  fillPoly(
    ctx,
    [
      [s0.x, s0.y],
      [s1.x, s1.y],
      [s2.x, s2.y],
      [s3.x, s3.y],
    ],
    `rgba(18, 11, 20, ${alpha})`,
  );
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  w: number,
  d: number,
  h: number,
  colors: {
    top: string;
    left: string;
    right: string;
    outline?: string;
    topHighlight?: string;
    ditherLeft?: string;
  },
  zBase = 0,
) {
  const p0 = isoToScreen(gx, gy, zBase + h);
  const p1 = isoToScreen(gx + w, gy, zBase + h);
  const p2 = isoToScreen(gx + w, gy + d, zBase + h);
  const p3 = isoToScreen(gx, gy + d, zBase + h);

  const b1 = isoToScreen(gx + w, gy, zBase);
  const b2 = isoToScreen(gx + w, gy + d, zBase);
  const b3 = isoToScreen(gx, gy + d, zBase);

  const outline = colors.outline ?? '#17121E';

  const leftFace: [number, number][] = [
    [p3.x, p3.y],
    [p2.x, p2.y],
    [b2.x, b2.y],
    [b3.x, b3.y],
  ];
  const rightFace: [number, number][] = [
    [p2.x, p2.y],
    [p1.x, p1.y],
    [b1.x, b1.y],
    [b2.x, b2.y],
  ];
  const topFace: [number, number][] = [
    [p0.x, p0.y],
    [p1.x, p1.y],
    [p2.x, p2.y],
    [p3.x, p3.y],
  ];

  fillPoly(ctx, leftFace, colors.left, outline);
  if (colors.ditherLeft) {
    ditherPoly(ctx, leftFace, colors.ditherLeft, 2);
  }
  fillPoly(ctx, rightFace, colors.right, outline);
  fillPoly(ctx, topFace, colors.top, outline);

  // Subtle rim highlight along top front-left edge for crisp pixel-art bevel
  if (colors.topHighlight) {
    ctx.strokeStyle = colors.topHighlight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y + 1);
    ctx.lineTo(p3.x + 1, p3.y);
    ctx.stroke();
  }
}

function drawRoomShell(ctx: CanvasRenderingContext2D) {
  const G = 8;
  const wallH = 84;

  // Atmospheric soft twilight radial backdrop behind diorama (no stark dead-black void)
  const bgGrad = ctx.createRadialGradient(ROOM_W / 2, ROOM_H * 0.46, 20, ROOM_W / 2, ROOM_H * 0.5, 175);
  bgGrad.addColorStop(0, '#262134');
  bgGrad.addColorStop(0.65, '#191623');
  bgGrad.addColorStop(1, '#121019');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, ROOM_W, ROOM_H);

  const topCorner = isoToScreen(0, 0, 0);
  const rightCorner = isoToScreen(G, 0, 0);
  const bottomCorner = isoToScreen(G, G, 0);
  const leftCorner = isoToScreen(0, G, 0);

  const topWallT = isoToScreen(0, 0, wallH);
  const rightWallT = isoToScreen(G, 0, wallH);
  const leftWallT = isoToScreen(0, G, wallH);

  // Drop shadow underneath floating diorama cutaway
  fillPoly(
    ctx,
    [
      [leftCorner.x + 2, leftCorner.y + 14],
      [bottomCorner.x, bottomCorner.y + 18],
      [rightCorner.x - 2, rightCorner.y + 14],
      [bottomCorner.x, bottomCorner.y + 6],
    ],
    'rgba(8, 6, 12, 0.55)',
  );

  // Cutaway floor slab thickness
  const slabDepth = 11;
  fillPoly(
    ctx,
    [
      [leftCorner.x, leftCorner.y],
      [bottomCorner.x, bottomCorner.y],
      [bottomCorner.x, bottomCorner.y + slabDepth],
      [leftCorner.x, leftCorner.y + slabDepth],
    ],
    '#321F2A',
    '#140E17',
  );
  fillPoly(
    ctx,
    [
      [bottomCorner.x, bottomCorner.y],
      [rightCorner.x, rightCorner.y],
      [rightCorner.x, rightCorner.y + slabDepth],
      [bottomCorner.x, bottomCorner.y + slabDepth],
    ],
    '#23151F',
    '#140E17',
  );

  // Outer wall side cutaways (gives solid 3D diorama thickness like primary reference)
  fillPoly(
    ctx,
    [
      [leftWallT.x - 6, leftWallT.y - 3],
      [leftWallT.x, leftWallT.y],
      [leftCorner.x, leftCorner.y + slabDepth],
      [leftCorner.x - 6, leftCorner.y + slabDepth - 3],
    ],
    '#1D1B2A',
    '#12101A',
  );
  fillPoly(
    ctx,
    [
      [rightWallT.x, rightWallT.y],
      [rightWallT.x + 6, rightWallT.y - 3],
      [rightCorner.x + 6, rightCorner.y + slabDepth - 3],
      [rightCorner.x, rightCorner.y + slabDepth],
    ],
    '#181624',
    '#12101A',
  );

  // Left interior wall (twilight slate indigo with dithered lower shadow)
  const leftWallPoly: [number, number][] = [
    [topWallT.x, topWallT.y],
    [leftWallT.x, leftWallT.y],
    [leftCorner.x, leftCorner.y],
    [topCorner.x, topCorner.y],
  ];
  fillPoly(ctx, leftWallPoly, '#3C3E5B', '#181422');
  ditherPoly(
    ctx,
    [
      [topCorner.x, topCorner.y - 38],
      [leftCorner.x, leftCorner.y - 38],
      [leftCorner.x, leftCorner.y],
      [topCorner.x, topCorner.y],
    ],
    'rgba(24, 21, 38, 0.35)',
    2,
  );
  // Wall cap bevel
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [leftWallT.x, leftWallT.y],
      [leftWallT.x - 6, leftWallT.y - 3],
      [topWallT.x, topWallT.y - 6],
    ],
    '#525578',
    '#181422',
  );

  // Right interior wall (deeper twilight indigo with subtle dither)
  const rightWallPoly: [number, number][] = [
    [topWallT.x, topWallT.y],
    [rightWallT.x, rightWallT.y],
    [rightCorner.x, rightCorner.y],
    [topCorner.x, topCorner.y],
  ];
  fillPoly(ctx, rightWallPoly, '#2F314A', '#181422');
  ditherPoly(
    ctx,
    [
      [topCorner.x, topCorner.y - 42],
      [rightCorner.x, rightCorner.y - 42],
      [rightCorner.x, rightCorner.y],
      [topCorner.x, topCorner.y],
    ],
    'rgba(18, 16, 30, 0.35)',
    2,
  );
  fillPoly(
    ctx,
    [
      [topWallT.x, topWallT.y],
      [rightWallT.x, rightWallT.y],
      [rightWallT.x + 6, rightWallT.y - 3],
      [topWallT.x, topWallT.y - 6],
    ],
    '#454869',
    '#181422',
  );

  // Baseboards along both walls
  fillPoly(
    ctx,
    [
      [topCorner.x, topCorner.y - 4],
      [leftCorner.x, leftCorner.y - 4],
      [leftCorner.x, leftCorner.y],
      [topCorner.x, topCorner.y],
    ],
    '#281D2B',
  );
  fillPoly(
    ctx,
    [
      [topCorner.x, topCorner.y - 4],
      [rightCorner.x, rightCorner.y - 4],
      [rightCorner.x, rightCorner.y],
      [topCorner.x, topCorner.y],
    ],
    '#211724',
  );

  // Warm honey-cedar wood floorboards with rich plank variation & pixel grain
  const plankColors = ['#C47A4B', '#D48A55', '#BA7144', '#DA955D', '#C97E4D', '#B66C41', '#CE8652', '#BE7546'];
  for (let gx = 0; gx < G; gx++) {
    const a = isoToScreen(gx, 0, 0);
    const b = isoToScreen(gx + 1, 0, 0);
    const c = isoToScreen(gx + 1, G, 0);
    const d = isoToScreen(gx, G, 0);
    const plankPts: [number, number][] = [
      [a.x, a.y],
      [b.x, b.y],
      [c.x, c.y],
      [d.x, d.y],
    ];
    fillPoly(ctx, plankPts, plankColors[gx % plankColors.length]!, '#733D22');
    if (gx % 2 === 1) {
      ditherPoly(ctx, plankPts, 'rgba(255, 224, 170, 0.14)', 3);
    } else {
      ditherPoly(ctx, plankPts, 'rgba(92, 42, 22, 0.15)', 3);
    }
  }
  // Staggered wood plank joints
  ctx.strokeStyle = 'rgba(79, 38, 20, 0.55)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < G; gx++) {
    for (let gy = 2; gy < G; gy += 2) {
      const offset = gx % 2 === 0 ? 0.3 : 1.1;
      if (gy + offset >= G) continue;
      const p1 = isoToScreen(gx, gy + offset, 0);
      const p2 = isoToScreen(gx + 1, gy + offset, 0);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  // Ornate woven Persian-style cozy rug with cream border & diamond medallion
  const rugPts = (pad: number): [number, number][] => {
    const p0 = isoToScreen(1.3 + pad, 2.1 + pad, 0.5);
    const p1 = isoToScreen(5.7 - pad, 2.1 + pad, 0.5);
    const p2 = isoToScreen(5.7 - pad, 6.3 - pad, 0.5);
    const p3 = isoToScreen(1.3 + pad, 6.3 - pad, 0.5);
    return [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
      [p3.x, p3.y],
    ];
  };
  fillPoly(ctx, rugPts(0), '#7D354C', '#4D1E2E');
  fillPoly(ctx, rugPts(0.28), '#DFB19B', '#66283C');
  const innerRug = rugPts(0.5);
  fillPoly(ctx, innerRug, '#9E465C', '#742F42');
  ditherPoly(ctx, innerRug, 'rgba(247, 212, 184, 0.28)', 2);
  fillPoly(ctx, rugPts(1.15), '#D99E86', '#85394D');
  fillPoly(ctx, rugPts(1.55), '#7C324A', '#F3D2BA');

  // LEFT WINDOW — recessed frame, golden-hour sky, warm sunlit trees, pleated plum curtains
  const drawWindowAndCurtains = (side: 'left' | 'right') => {
    const pt = (u: number, z: number) =>
      side === 'left' ? isoToScreen(0, u, z) : isoToScreen(u, 0, z);

    const wStart = side === 'left' ? 2.1 : 2.3;
    const wEnd = side === 'left' ? 5.1 : 5.3;

    // Recessed dark frame surround
    const fr0 = pt(wStart - 0.14, 68);
    const fr1 = pt(wEnd + 0.14, 68);
    const fr2 = pt(wEnd + 0.14, 22);
    const fr3 = pt(wStart - 0.14, 22);
    fillPoly(
      ctx,
      [
        [fr0.x, fr0.y],
        [fr1.x, fr1.y],
        [fr2.x, fr2.y],
        [fr3.x, fr3.y],
      ],
      '#5A3527',
      '#1C131C',
    );

    // Golden-hour glass gradient
    const g0 = pt(wStart, 66);
    const g1 = pt(wEnd, 66);
    const g2 = pt(wEnd, 25);
    const g3 = pt(wStart, 25);
    fillPoly(
      ctx,
      [
        [g0.x, g0.y],
        [g1.x, g1.y],
        [g2.x, g2.y],
        [g3.x, g3.y],
      ],
      side === 'left' ? '#FFF0C2' : '#FCE4AF',
      '#3B231A',
    );
    // Warm sunlit horizon band at bottom of window
    const h0 = pt(wStart, 40);
    const h1 = pt(wEnd, 40);
    fillPoly(
      ctx,
      [
        [h0.x, h0.y],
        [h1.x, h1.y],
        [g2.x, g2.y],
        [g3.x, g3.y],
      ],
      '#F5C982',
    );
    // Soft exterior tree foliage silhouette
    const f0 = pt(side === 'left' ? 3.5 : 2.4, 54);
    const f1 = pt(side === 'left' ? 5.1 : 4.2, 50);
    const f2 = pt(side === 'left' ? 5.1 : 4.2, 26);
    const f3 = pt(side === 'left' ? 3.3 : 2.4, 26);
    fillPoly(
      ctx,
      [
        [f0.x, f0.y],
        [f1.x, f1.y],
        [f2.x, f2.y],
        [f3.x, f3.y],
      ],
      side === 'left' ? '#8CA67B' : '#6A876A',
    );
    ditherPoly(
      ctx,
      [
        [f0.x, f0.y],
        [f1.x, f1.y],
        [f2.x, f2.y],
        [f3.x, f3.y],
      ],
      '#4E6A52',
      2,
    );

    // Center mullion & horizontal sash bar
    const midU = (wStart + wEnd) / 2;
    const mT = pt(midU, 66);
    const mB = pt(midU, 25);
    const sL = pt(wStart, 46);
    const sR = pt(wEnd, 46);
    ctx.strokeStyle = '#6E402B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mT.x, mT.y);
    ctx.lineTo(mB.x, mB.y);
    ctx.moveTo(sL.x, sL.y);
    ctx.lineTo(sR.x, sR.y);
    ctx.stroke();

    // Wooden sill ledge
    const sill0 = pt(wStart - 0.16, 25);
    const sill1 = pt(wEnd + 0.16, 25);
    const sill2 = pt(wEnd + 0.16, 22);
    const sill3 = pt(wStart - 0.16, 22);
    fillPoly(
      ctx,
      [
        [sill0.x, sill0.y],
        [sill1.x, sill1.y],
        [sill2.x, sill2.y],
        [sill3.x, sill3.y],
      ],
      '#B07447',
      '#45281A',
    );

    // Curtain rod + round finials
    const rodL = pt(wStart - 0.85, 71);
    const rodR = pt(wEnd + 0.85, 71);
    ctx.strokeStyle = '#9C6642';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rodL.x, rodL.y);
    ctx.lineTo(rodR.x, rodR.y);
    ctx.stroke();
    px(ctx, rodL.x - 2, rodL.y - 2, 4, 4, '#C98A55');
    px(ctx, rodR.x - 2, rodR.y - 2, 4, 4, '#C98A55');

    // Pleated plum curtains with vertical fold highlights
    const drawCurtainPanel = (u0: number, u1: number) => {
      const c0 = pt(u0, 70);
      const c1 = pt(u1, 70);
      const c2 = pt(u1 + 0.06, 15);
      const c3 = pt(u0 - 0.04, 15);
      const poly: [number, number][] = [
        [c0.x, c0.y],
        [c1.x, c1.y],
        [c2.x, c2.y],
        [c3.x, c3.y],
      ];
      fillPoly(ctx, poly, side === 'left' ? '#7D2F5C' : '#6B264F', '#321026');
      // Fold highlight stripe
      const fA = pt((u0 + u1) / 2, 69);
      const fB = pt((u0 + u1) / 2 + 0.02, 16);
      ctx.strokeStyle = side === 'left' ? '#B35384' : '#96426F';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fA.x, fA.y);
      ctx.lineTo(fB.x, fB.y);
      ctx.stroke();
      // Rim sunlit edge facing window
      const sunU = u0 < wStart ? u1 - 0.08 : u0 + 0.08;
      const eA = pt(sunU, 69);
      const eB = pt(sunU, 17);
      ctx.strokeStyle = '#E594A4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(eA.x, eA.y);
      ctx.lineTo(eB.x, eB.y);
      ctx.stroke();
    };

    drawCurtainPanel(wStart - 0.72, wStart + 0.22);
    if (side === 'left') {
      drawCurtainPanel(wEnd - 0.22, wEnd + 0.72);
    } else {
      drawCurtainPanel(wEnd - 0.18, wEnd + 0.55);
    }
  };

  drawWindowAndCurtains('left');
  drawWindowAndCurtains('right');

  // Small framed twilight harbor painting near the back corner
  const art0 = isoToScreen(0.45, 0, 68);
  const art1 = isoToScreen(1.35, 0, 68);
  const art2 = isoToScreen(1.35, 0, 47);
  const art3 = isoToScreen(0.45, 0, 47);
  fillPoly(
    ctx,
    [
      [art0.x, art0.y],
      [art1.x, art1.y],
      [art2.x, art2.y],
      [art3.x, art3.y],
    ],
    '#8A4252',
    '#2C1B22',
  );
  // Sunset sky + tiny sun inside frame
  const artMidX = Math.round((art0.x + art1.x) / 2);
  px(ctx, artMidX - 3, art0.y + 5, 6, 4, '#E89B5A');
  px(ctx, artMidX - 1, art0.y + 6, 3, 3, '#FFE08A');
  px(ctx, artMidX - 3, art0.y + 10, 6, 5, '#3E2D47');

  // Warm fairy string lights draped gracefully along upper-left wall
  const sA = isoToScreen(0, 1.0, 79);
  const sB = isoToScreen(0, 3.6, 71);
  const sC = isoToScreen(0, 6.4, 78);
  ctx.strokeStyle = '#1E192A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sA.x, sA.y);
  ctx.quadraticCurveTo(sB.x, sB.y + 7, sC.x, sC.y);
  ctx.stroke();
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const lx = sA.x + (sC.x - sA.x) * t;
    const ly = sA.y + (sC.y - sA.y) * t + Math.sin(t * Math.PI) * 6;
    px(ctx, lx - 3, ly - 3, 7, 7, 'rgba(255, 222, 148, 0.22)');
    px(ctx, lx - 2, ly - 2, 5, 5, 'rgba(255, 234, 174, 0.42)');
    px(ctx, lx - 1, ly - 1, 2, 2, '#FFF7D6');
  }

  // Lush corner potted monstera plant at (0.65, 0.65)
  drawIsoShadow(ctx, 0.42, 0.42, 0.95, 0.95, 0.28);
  drawIsoBox(ctx, 0.45, 0.45, 0.9, 0.9, 10, {
    top: '#9C5E3C',
    left: '#BD754C',
    right: '#844B2E',
    topHighlight: '#D49164',
  });
  const plantBase = isoToScreen(0.9, 0.9, 10);
  // Stems rising from terracotta pot
  ctx.strokeStyle = '#24422C';
  ctx.lineWidth = 1;
  for (const [tx, ty] of [
    [-9, -11],
    [-6, -19],
    [1, -24],
    [9, -17],
    [10, -10],
  ]) {
    ctx.beginPath();
    ctx.moveTo(plantBase.x, plantBase.y - 2);
    ctx.lineTo(plantBase.x + tx, plantBase.y + ty);
    ctx.stroke();
  }
  const leafClusters: [number, number, string, string][] = [
    [-10, -11, '#366143', '#538F60'],
    [-7, -19, '#3D6D4B', '#62A36E'],
    [0, -25, '#487E55', '#7AC284'],
    [9, -18, '#386245', '#589464'],
    [11, -10, '#3D6D4B', '#64A470'],
    [-3, -14, '#4E875B', '#82CA8B'],
    [5, -13, '#447A52', '#73B87C'],
    [0, -7, '#335B3E', '#528A5E'],
  ];
  for (const [dx, dy, dark, light] of leafClusters) {
    const lx = plantBase.x + dx;
    const ly = plantBase.y + dy;
    // Organic rounded pixel-art leaf cluster (no sharp square corners)
    px(ctx, lx - 4, ly - 4, 8, 8, '#17271C');
    px(ctx, lx - 5, ly - 2, 10, 4, '#17271C');
    px(ctx, lx - 3, ly - 3, 6, 6, dark);
    px(ctx, lx - 4, ly - 2, 8, 4, dark);
    px(ctx, lx - 3, ly - 3, 4, 2, light);
    px(ctx, lx - 2, ly - 1, 2, 1, light);
  }

  // Tall cozy wooden bookcase on right wall at (6.05, 0.15)
  drawIsoShadow(ctx, 6.0, 0.15, 1.55, 0.95, 0.3);
  drawIsoBox(ctx, 6.05, 0.15, 1.5, 0.85, 58, {
    top: '#543A46',
    left: '#412C37',
    right: '#2E1F29',
    topHighlight: '#725260',
  });
  // Recessed dark shelf alcoves + colorful varied books
  const bookPalette = ['#D95F59', '#E8A449', '#5B9BD5', '#4EA87E', '#C98B7C', '#9E6BB0', '#F0CF85'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const z = 8 + shelf * 12;
    const al0 = isoToScreen(6.14, 1.0, z + 9);
    const al1 = isoToScreen(7.46, 1.0, z + 9);
    const al2 = isoToScreen(7.46, 1.0, z);
    const al3 = isoToScreen(6.14, 1.0, z);
    fillPoly(
      ctx,
      [
        [al0.x, al0.y],
        [al1.x, al1.y],
        [al2.x, al2.y],
        [al3.x, al3.y],
      ],
      '#21161F',
    );
    for (let b = 0; b < 6; b++) {
      const bh = 6 + ((shelf + b) % 3);
      const p = isoToScreen(6.2 + b * 0.21, 1.0, z);
      px(ctx, p.x - 1, p.y - bh, 3, bh, bookPalette[(shelf * 5 + b) % bookPalette.length]!);
      px(ctx, p.x - 1, p.y - bh, 1, bh, 'rgba(255,255,255,0.2)');
    }
  }
  // Trailing pothos plant + cozy plush fox on top of bookcase
  const shelfTop = isoToScreen(6.5, 0.55, 58);
  px(ctx, shelfTop.x - 11, shelfTop.y - 6, 8, 8, '#3B6D49');
  px(ctx, shelfTop.x - 10, shelfTop.y - 5, 5, 5, '#68AB72');
  px(ctx, shelfTop.x - 13, shelfTop.y + 1, 5, 11, '#4C865A');
  px(ctx, shelfTop.x - 12, shelfTop.y + 3, 3, 7, '#7BC083');
  // Plushie
  px(ctx, shelfTop.x + 2, shelfTop.y - 8, 9, 8, '#1B141D');
  px(ctx, shelfTop.x + 3, shelfTop.y - 7, 7, 6, '#E89B49');
  px(ctx, shelfTop.x + 4, shelfTop.y - 6, 4, 3, '#FCE0B2');

  // Round cozy side table near rug at (1.55, 3.15) with open notebook & steaming mug
  drawIsoShadow(ctx, 1.45, 3.05, 0.9, 0.9, 0.26);
  drawIsoBox(ctx, 1.48, 3.08, 0.85, 0.85, 9, {
    top: '#9C6450',
    left: '#78493A',
    right: '#593429',
    topHighlight: '#BC826B',
  });
  const tb = isoToScreen(1.88, 3.45, 9);
  // Open study book on side table
  px(ctx, tb.x - 7, tb.y - 3, 7, 4, '#EFE5D6');
  px(ctx, tb.x - 4, tb.y - 3, 1, 4, '#B5A594');
  // Ceramic mug
  px(ctx, tb.x + 2, tb.y - 5, 4, 4, '#F5EFE6');
  px(ctx, tb.x + 3, tb.y - 5, 2, 1, '#7A462B');
}

function drawBed(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  drawIsoShadow(ctx, 2.1, 0.3, 3.25, 1.55, 0.3);
  if (tier === 1) {
    // Cozy fold-out sofa bed (warm salmon-peach cushions matching primary reference vibe)
    drawIsoBox(ctx, 2.2, 0.38, 3.1, 1.48, 9, {
      top: '#EAB68B',
      left: '#C78E66',
      right: '#9E6A47',
      topHighlight: '#FAD1AD',
      ditherLeft: 'rgba(92, 46, 28, 0.2)',
    });
    // Backrest & side arms
    drawIsoBox(ctx, 2.2, 0.25, 3.1, 0.45, 20, {
      top: '#DC9F74',
      left: '#BA7E57',
      right: '#8F5B3C',
      topHighlight: '#F0BC95',
    });
    drawIsoBox(ctx, 2.15, 0.38, 0.34, 1.48, 14, {
      top: '#D4956B',
      left: '#B37750',
      right: '#8A5638',
    });
    drawIsoBox(ctx, 5.0, 0.38, 0.34, 1.48, 14, {
      top: '#D4956B',
      left: '#B37750',
      right: '#8A5638',
    });
    // Cushioned seam line
    const seamA = isoToScreen(3.75, 0.72, 9);
    const seamB = isoToScreen(3.75, 1.85, 9);
    ctx.strokeStyle = 'rgba(130, 74, 46, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(seamA.x, seamA.y);
    ctx.lineTo(seamB.x, seamB.y);
    ctx.stroke();
    // Accent plum throw pillow tucked snugly against the left backrest corner
    drawIsoBox(ctx, 2.58, 0.64, 0.72, 0.56, 5, {
      top: '#AC5268',
      left: '#873A4F',
      right: '#69293B',
      topHighlight: '#CF7388',
    }, 6.5);
  } else {
    // Upgraded Cedar Cushioned Daybed (rich walnut-cedar frame, deep forest emerald bedding, warm amber quilt, dual cream pillows)
    drawIsoBox(ctx, 2.1, 0.32, 3.32, 1.62, 11, {
      top: '#3B7561',
      left: '#854D32',
      right: '#5E3420',
      topHighlight: '#55967F',
      ditherLeft: 'rgba(40, 18, 10, 0.22)',
    });
    // Carved cedar headboard
    drawIsoBox(ctx, 2.08, 0.2, 3.36, 0.44, 24, {
      top: '#AD6F4A',
      left: '#875133',
      right: '#613822',
      topHighlight: '#CE9169',
    });
    // Folded golden-amber quilted throw blanket
    drawIsoBox(ctx, 3.45, 0.46, 1.92, 1.44, 3.5, {
      top: '#EBA84D',
      left: '#C78230',
      right: '#9E611E',
      topHighlight: '#FFCA78',
    }, 11);
    // Two plump cream pillows with warm trim
    drawIsoBox(ctx, 2.28, 0.62, 0.85, 0.56, 6, {
      top: '#F7F1E7',
      left: '#D9CBB9',
      right: '#B8A896',
      topHighlight: '#FFFFFF',
    }, 11);
    drawIsoBox(ctx, 2.28, 1.24, 0.78, 0.52, 5.5, {
      top: '#F2E7D8',
      left: '#D1C2AF',
      right: '#B0A08E',
      topHighlight: '#FFFFFF',
    }, 11);
  }
}

function drawDecor(ctx: CanvasRenderingContext2D, tier: 1 | 2, animFrame: 0 | 1 | 2 | 3) {
  // Side wooden stand along left wall at (0.2, 4.15)
  drawIsoShadow(ctx, 0.18, 4.15, 1.15, 2.25, 0.32);
  drawIsoBox(ctx, 0.2, 4.15, 1.1, 2.25, 16, {
    top: '#4E3848',
    left: '#3B2837',
    right: '#291B27',
    topHighlight: '#6B4F63',
  });
  // Shelf cubby detail on stand front
  const cub = isoToScreen(0.95, 5.3, 6);
  px(ctx, cub.x - 10, cub.y - 3, 18, 6, '#1E141E');
  px(ctx, cub.x - 8, cub.y - 1, 6, 3, '#5B9BD5');
  px(ctx, cub.x, cub.y - 1, 6, 3, '#4EA87E');

  if (tier === 1) {
    // Starter: Neat poker strategy books + terracotta potted succulent
    drawIsoBox(ctx, 0.36, 4.45, 0.72, 0.92, 5, {
      top: '#609ED6',
      left: '#4379AC',
      right: '#305C87',
      topHighlight: '#8AC0F0',
    }, 16);
    drawIsoBox(ctx, 0.44, 5.48, 0.62, 0.62, 6, {
      top: '#CA8152',
      left: '#A16039',
      right: '#7D4728',
    }, 16);
    const pt = isoToScreen(0.75, 5.78, 22);
    px(ctx, pt.x - 5, pt.y - 7, 10, 7, '#1B2F24');
    px(ctx, pt.x - 4, pt.y - 6, 8, 5, '#4EA87E');
    px(ctx, pt.x - 2, pt.y - 9, 5, 4, '#80D9A8');
  } else {
    // Tier 2: Illuminated Animated Reef Aquarium (4-frame fish & bubbles + glowing ambient teal wash!)
    const glow = isoToScreen(0.75, 5.25, 24);
    ctx.fillStyle = 'rgba(72, 206, 232, 0.14)';
    ctx.fillRect(glow.x - 30, glow.y - 22, 60, 40);
    ctx.fillStyle = 'rgba(110, 232, 248, 0.10)';
    ctx.fillRect(glow.x - 20, glow.y - 14, 40, 26);

    drawIsoBox(ctx, 0.24, 4.28, 1.02, 2.02, 16, {
      top: '#8CECF8',
      left: '#2983AC',
      right: '#1E6487',
      outline: '#B8F6FF',
      topHighlight: '#E6FDFF',
    }, 16);

    const coral = isoToScreen(0.75, 5.25, 19);
    // Sand & swaying coral/kelp
    const kelpShift = animFrame % 2 === 0 ? 0 : 1;
    px(ctx, coral.x - 9, coral.y, 4, 4, '#DF6F5D');
    px(ctx, coral.x - 5, coral.y + 1, 3, 3, '#E8A449');
    px(ctx, coral.x + 3 + kelpShift, coral.y - 5, 2, 7, '#4EA87E');
    px(ctx, coral.x + 6 - kelpShift, coral.y - 3, 2, 5, '#6CD19E');

    // 4-frame swimming orange clownfish & golden tang
    const fishOffsets = [-7, -2, 3, -1];
    const fx = fishOffsets[animFrame]!;
    px(ctx, coral.x + fx, coral.y - 8, 4, 2, '#FF9E3D');
    px(ctx, coral.x + fx + 1, coral.y - 8, 1, 2, '#FFF5E0');
    px(ctx, coral.x - fx, coral.y - 11, 3, 2, '#FFE07D');

    // Rising bubbles across 4 frames
    const bubY = [4, 7, 10, 13][animFrame]!;
    px(ctx, coral.x + 5, coral.y - bubY, 2, 2, '#E8FDFF');
    px(ctx, coral.x - 3, coral.y - ((bubY + 5) % 13) - 2, 1, 1, '#D2F8FF');
  }
}

function drawChair(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  drawIsoShadow(ctx, 3.6, 4.4, 1.0, 1.0, 0.28);
  const base = isoToScreen(4.1, 4.9, 0);
  if (tier === 1) {
    // Worn studio swivel chair
    px(ctx, base.x - 8, base.y - 2, 16, 3, '#1F1D29');
    px(ctx, base.x - 6, base.y + 1, 3, 2, '#14121A');
    px(ctx, base.x + 4, base.y + 1, 3, 2, '#14121A');
    px(ctx, base.x - 1, base.y - 8, 3, 7, '#302E3D');
    drawIsoBox(ctx, 3.65, 4.45, 0.95, 0.95, 4, {
      top: '#5E647C',
      left: '#464A61',
      right: '#34374A',
      topHighlight: '#7B829E',
    }, 7);
    drawIsoBox(ctx, 3.58, 4.4, 0.28, 0.96, 14, {
      top: '#6B718A',
      left: '#4E536B',
      right: '#3B3F54',
      topHighlight: '#8A91AD',
    }, 11);
  } else {
    // Tier 2: Ergonomic Studio Chair — taller contoured backrest, headrest, armrests, bronze base
    px(ctx, base.x - 10, base.y - 2, 20, 3, '#191722');
    px(ctx, base.x - 9, base.y + 1, 3, 2, '#100E16');
    px(ctx, base.x, base.y + 1, 3, 2, '#100E16');
    px(ctx, base.x + 7, base.y + 1, 3, 2, '#100E16');
    px(ctx, base.x - 1, base.y - 9, 3, 8, '#D49246');
    drawIsoBox(ctx, 3.58, 4.38, 1.06, 1.06, 5, {
      top: '#44536E',
      left: '#303C52',
      right: '#222B3B',
      topHighlight: '#627494',
    }, 7);
    // High contoured backrest + lumbar gold stitch + headrest
    drawIsoBox(ctx, 3.52, 4.34, 0.32, 1.08, 21, {
      top: '#E8A449',
      left: '#3B4A66',
      right: '#283347',
      topHighlight: '#FFD080',
    }, 12);
    // Armrests
    drawIsoBox(ctx, 3.7, 5.34, 0.65, 0.16, 4, {
      top: '#D49246',
      left: '#303A4D',
      right: '#222A38',
    }, 12);
  }
}

function drawDesk(ctx: CanvasRenderingContext2D, tier: 1 | 2) {
  const gx = tier === 1 ? 4.78 : 4.62;
  const gy = tier === 1 ? 3.85 : 3.6;
  const w = tier === 1 ? 1.38 : 1.58;
  const d = tier === 1 ? 2.45 : 2.86;

  drawIsoShadow(ctx, gx, gy, w, d, 0.32);

  // Desk legs
  const legs: [number, number][] = [
    [gx + 0.1, gy + 0.1],
    [gx + w - 0.14, gy + 0.1],
    [gx + 0.1, gy + d - 0.14],
    [gx + w - 0.14, gy + d - 0.14],
  ];
  for (const [lx, ly] of legs) {
    const bot = isoToScreen(lx, ly, 0);
    px(ctx, bot.x - 2, bot.y - 16, 4, 16, '#140E16');
    px(ctx, bot.x - 1, bot.y - 16, 2, 15, tier === 1 ? '#3B2834' : '#573322');
  }

  // Tabletop
  drawIsoBox(
    ctx,
    gx,
    gy,
    w,
    d,
    3.5,
    tier === 1
      ? { top: '#633F4A', left: '#4A2D37', right: '#361F28', topHighlight: '#855866' }
      : { top: '#965A38', left: '#734024', right: '#522C17', topHighlight: '#BA7850' },
    15,
  );

  // Desk mat + keyboard + mouse on desk surface
  const kb = isoToScreen(gx + 0.35, gy + d * 0.56, 18.5);
  px(ctx, kb.x - 6, kb.y - 2, 10, 4, '#242330');
  px(ctx, kb.x - 5, kb.y - 1, 8, 2, '#4A4D63');
  px(ctx, kb.x - 10, kb.y + 2, 3, 2, '#D8D2CA'); // mouse

  // Iconic warm glowing amber lava lamp on back-right corner of desk!
  const lampPos = isoToScreen(gx + 0.78, gy + 0.45, 18.5);
  px(ctx, lampPos.x - 12, lampPos.y - 19, 24, 22, 'rgba(242, 134, 62, 0.16)');
  px(ctx, lampPos.x - 7, lampPos.y - 15, 14, 14, 'rgba(255, 184, 82, 0.25)');
  px(ctx, lampPos.x - 3, lampPos.y - 3, 6, 3, '#D8D2CB');
  px(ctx, lampPos.x - 4, lampPos.y - 12, 8, 9, '#1F141A');
  px(ctx, lampPos.x - 3, lampPos.y - 11, 6, 8, '#E85A38');
  px(ctx, lampPos.x - 2, lampPos.y - 10, 4, 6, '#FFB347');
  px(ctx, lampPos.x - 1, lampPos.y - 9, 2, 3, '#FFF5C2');

  if (tier === 2) {
    // Tier 2 Walnut Desk extras: open poker range notebook & small chip stack coaster
    const nb = isoToScreen(gx + 0.58, gy + d - 0.55, 18.5);
    px(ctx, nb.x - 5, nb.y - 3, 8, 5, '#F5EFE6');
    px(ctx, nb.x - 4, nb.y - 2, 6, 1, '#4EA87E');
    px(ctx, nb.x - 4, nb.y, 4, 1, '#D95F59');
    // Poker chip stack
    px(ctx, nb.x + 5, nb.y - 4, 4, 2, '#D95F59');
    px(ctx, nb.x + 5, nb.y - 6, 4, 2, '#E8A449');
  }
}

function drawComputer(
  ctx: CanvasRenderingContext2D,
  tier: 1 | 2,
  mode: 'off' | 'study' | 'poker',
  pulseFrame: 0 | 1,
) {
  const screenLeftColor =
    mode === 'off'
      ? '#343A4D'
      : mode === 'poker'
        ? '#1F6B4E'
        : pulseFrame === 0
          ? '#4D8EC9'
          : '#5E9ED9';
  const screenRightColor =
    mode === 'off'
      ? '#3D4459'
      : mode === 'poker'
        ? '#2B8562'
        : pulseFrame === 0
          ? '#7AB8EC'
          : '#8CC5F5';

  if (tier === 1) {
    const stand = isoToScreen(5.42, 5.1, 18.5);
    px(ctx, stand.x - 4, stand.y - 5, 8, 5, '#222430');
    drawIsoBox(ctx, 5.26, 4.52, 0.26, 1.24, 14, {
      top: '#63687D',
      left: screenLeftColor,
      right: '#36394A',
      topHighlight: '#858BA3',
    }, 22);
    if (mode !== 'off') {
      const gl = isoToScreen(5.1, 5.15, 29);
      px(
        ctx,
        gl.x - 11,
        gl.y - 8,
        16,
        14,
        mode === 'poker' ? 'rgba(78, 168, 126, 0.22)' : 'rgba(91, 155, 213, 0.22)',
      );
      // Tiny screen chart or poker cards pixels
      px(ctx, gl.x - 2, gl.y - 2, 4, 2, mode === 'poker' ? '#F5EFE6' : '#FFE08A');
      px(ctx, gl.x + 1, gl.y + 1, 3, 2, mode === 'poker' ? '#E8A449' : '#B8E0FF');
    }
  } else {
    // Tier 2: Sleek Dual-Screen Study Rig with amber trim & live screen graphics
    const s1 = isoToScreen(5.4, 4.65, 18.5);
    const s2 = isoToScreen(5.4, 5.8, 18.5);
    px(ctx, s1.x - 3, s1.y - 5, 6, 5, '#1D1F2B');
    px(ctx, s2.x - 3, s2.y - 5, 6, 5, '#1D1F2B');

    drawIsoBox(ctx, 5.22, 4.05, 0.24, 1.18, 15, {
      top: '#E8A449',
      left: mode === 'off' ? '#363D50' : '#3C8A6E',
      right: '#2A2D3D',
      topHighlight: '#FFD080',
    }, 22);
    drawIsoBox(ctx, 5.22, 5.3, 0.24, 1.18, 15, {
      top: '#E8A449',
      left: screenRightColor,
      right: '#2A2D3D',
      topHighlight: '#FFD080',
    }, 22);

    if (mode !== 'off') {
      const gl = isoToScreen(5.05, 5.2, 29);
      px(
        ctx,
        gl.x - 14,
        gl.y - 11,
        22,
        20,
        mode === 'poker' ? 'rgba(78, 168, 126, 0.22)' : 'rgba(110, 178, 232, 0.22)',
      );
    }
  }
}

function drawParcel(ctx: CanvasRenderingContext2D) {
  drawIsoShadow(ctx, 1.95, 6.1, 1.05, 1.05, 0.34);
  drawIsoBox(ctx, 2.0, 6.15, 1.0, 1.0, 9.5, {
    top: '#D9A86E',
    left: '#BD8950',
    right: '#966738',
    outline: '#3A2312',
    topHighlight: '#F0C892',
  });
  // Packing tape + shipping label
  const top = isoToScreen(2.5, 6.65, 9.5);
  px(ctx, top.x - 4, top.y - 1, 8, 2, '#F7EFE4');
  px(ctx, top.x - 1, top.y - 3, 2, 6, '#B88146');
}

function drawSunbeams(ctx: CanvasRenderingContext2D) {
  ctx.save();
  const wTop = isoToScreen(0, 2.1, 64);
  const wBot = isoToScreen(0, 5.1, 25);
  const f1 = isoToScreen(4.9, 2.8, 0);
  const f2 = isoToScreen(3.9, 7.3, 0);

  const grad = ctx.createLinearGradient(wTop.x, wTop.y, f2.x, f2.y);
  grad.addColorStop(0, 'rgba(255, 232, 168, 0.28)');
  grad.addColorStop(0.55, 'rgba(255, 210, 132, 0.14)');
  grad.addColorStop(1, 'rgba(255, 192, 114, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(wTop.x, wTop.y);
  ctx.lineTo(f1.x, f1.y);
  ctx.lineTo(f2.x, f2.y);
  ctx.lineTo(wBot.x, wBot.y);
  ctx.closePath();
  ctx.fill();

  // Warm sunlit patch falling across floorboards & rug
  const p0 = isoToScreen(0.5, 3.5, 0);
  const p1 = isoToScreen(4.4, 3.5, 0);
  const p2 = isoToScreen(4.4, 6.9, 0);
  const p3 = isoToScreen(0.5, 6.9, 0);
  fillPoly(
    ctx,
    [
      [p0.x, p0.y],
      [p1.x, p1.y],
      [p2.x, p2.y],
      [p3.x, p3.y],
    ],
    'rgba(255, 216, 138, 0.16)',
  );
  ctx.restore();
}

function drawEveningTint(ctx: CanvasRenderingContext2D) {
  // Subtle indigo night tint overlay (modulated by clockHour in RoomScene)
  ctx.fillStyle = 'rgba(24, 26, 56, 0.24)';
  ctx.fillRect(0, 0, ROOM_W, ROOM_H);
}

// Hand-crafted cozy pixel-art protagonist palette (warm outlines, rich hair highlights, expressive face)
const HERO_PALETTE: Record<string, string> = {
  o: '#1B131B', // dark ink outline
  h: '#2C1D24', // deep chestnut-espresso hair
  H: '#543840', // warm hair highlight
  s: '#F5C9A3', // warm skin base
  S: '#DDA37D', // skin shadow
  b: '#E88D82', // soft cheek warmth
  e: '#1A1319', // eye pupil
  w: '#FFF8F0', // eye sparkle / shirt collar
  t: '#537CD6', // signature cozy periwinkle-blue top
  T: '#739BF0', // shirt sunlit highlight
  d: '#3658A8', // shirt shadow
  p: '#2B283A', // charcoal trousers
  P: '#433F59', // trouser highlight
  k: '#1E1A26', // shoes
  a: '#E8A449', // amber accent / bowl / cap
  g: '#4EA87E', // emerald accent
};

function drawSeatedHero(
  ctx: CanvasRenderingContext2D,
  mode: 'idle' | 'study',
  frame: 0 | 1 | 2 | 3,
) {
  const p = isoToScreen(4.12, 4.92, 7);
  const bobY = frame === 1 || frame === 2 ? -1 : 0;
  const blink = mode === 'idle' && frame === 2;
  const typeAlt = mode === 'study' && (frame === 1 || frame === 3);

  // Expressive 18x29 pixel-art seated protagonist facing SE toward desk & monitor
  const sprite: string[] = [
    '....ooooooo.......',
    '...ohHHhhhho......',
    '..ohHhhhhhhho.....',
    '..ohhhsssssho.....',
    '..ohhssssssho.....',
    blink
      ? '..ohhssesseso.....'
      : '..ohhssewsewo.....',
    '..ohhssbsssbo.....',
    '..ohhSsssssSo.....',
    '...ohhoSSSoo......',
    '...oTTttttdo......',
    '..oTTttttttdo.....',
    typeAlt
      ? '..oTttttttssso....'
      : '..oTtttttttddo....',
    '..oTtttttttdsso...',
    typeAlt
      ? '..odttttttdso.....'
      : '..odttttttdsso....',
    '...odddttddoo.....',
    '...opppPPPpo......',
    '...oppppppppo.....',
    '....oopp..ppo.....',
    '....oopp..ppo.....',
    '....okko..okko....',
  ];

  drawPixelMatrix(ctx, p.x - 8, p.y - 25 + bobY, sprite, HERO_PALETTE, 1);

  // When studying, add gentle floating amber/sky insight motes near monitor
  if (mode === 'study') {
    const dy = [0, -2, -3, -1][frame]!;
    px(ctx, p.x + 12, p.y - 28 + dy, 3, 3, '#FFE08A');
    px(ctx, p.x + 17, p.y - 23 - dy, 2, 2, '#8CC5F5');
    if (frame === 1 || frame === 2) {
      px(ctx, p.x + 8, p.y - 33, 2, 2, '#62BF94');
    }
  }
}

function drawRestingHero(ctx: CanvasRenderingContext2D, frame: 0 | 1 | 2 | 3) {
  const p = isoToScreen(3.55, 1.15, 11);
  const breath = frame === 1 || frame === 2 ? -1 : 0;

  // Cozy sleeping hero resting head on sofa/daybed pillow
  const sprite: string[] = [
    '..oooooo................',
    '.ohHHhhho...............',
    '.ohhsssho..ooooooooo....',
    '.ohsSsSsoooTTttttttto...',
    '.oohhhhoooTTttttttpppo..',
    '..oooo..odddtttpppppppo.',
    '.........ooooooooooooo..',
  ];
  drawPixelMatrix(ctx, p.x - 19, p.y - 9 + breath, sprite, HERO_PALETTE, 1);

  // Drifting pixel Z · z · Z across 4 frames
  const zOff = frame;
  px(ctx, p.x - 15 + zOff, p.y - 16 - zOff, 4, 1, '#F5EFE6');
  px(ctx, p.x - 13 + zOff, p.y - 15 - zOff, 2, 1, '#F5EFE6');
  px(ctx, p.x - 15 + zOff, p.y - 14 - zOff, 4, 1, '#F5EFE6');
  if (frame >= 1) {
    px(ctx, p.x - 9 + zOff, p.y - 21 - Math.floor(zOff / 2), 3, 1, 'rgba(245,239,230,0.75)');
    px(ctx, p.x - 9 + zOff, p.y - 19 - Math.floor(zOff / 2), 3, 1, 'rgba(245,239,230,0.75)');
  }
}

function drawEatingHero(ctx: CanvasRenderingContext2D, frame: 0 | 1 | 2 | 3) {
  const p = isoToScreen(2.42, 3.65, 2);
  const lift = frame === 1 || frame === 2 ? -1 : 0;

  const sprite: string[] = [
    '...ooooooo....',
    '..ohHHhhhho...',
    '.ohhhsssssho..',
    '.ohhsewsewho..',
    '.ohhssbsssbo..',
    '..ohhoSSSoo...',
    '..oTTttttdo...',
    '.oTtttttttdo..',
    '.oaaatttttdo..',
    '..oaaatttdo...',
    '..opppppppo...',
    '...opp..ppo...',
    '...okk..kko...',
  ];
  drawPixelMatrix(ctx, p.x - 7, p.y - 23 + lift, sprite, HERO_PALETTE, 1);

  // Rising pixel steam above ramen/noodle bowl
  const s1 = (frame * 2) % 6;
  const s2 = ((frame + 2) * 2) % 6;
  px(ctx, p.x - 6, p.y - 17 - s1, 1, 3, 'rgba(255, 245, 232, 0.78)');
  px(ctx, p.x - 3, p.y - 16 - s2, 1, 3, 'rgba(255, 245, 232, 0.62)');
}

/**
 * Diegetic off-home pixel-art vignette in the bottom-left corner of the room scene
 * whenever the hero is away working a shift or playing at a Live Smalltown poker club.
 * Ensures the hero is NEVER shown idly sitting at home while out at work or a live club!
 */
function drawOffHomeVignette(
  ctx: CanvasRenderingContext2D,
  kind: 'courier' | 'barista' | 'live_club',
  frame: 0 | 1 | 2 | 3,
) {
  const vx = 8;
  const vy = 152;
  const vw = 88;
  const vh = 62;

  // Frame backing with warm timber-and-gold diorama border
  px(ctx, vx - 2, vy - 2, vw + 4, vh + 4, '#14101A');
  px(ctx, vx - 1, vy - 1, vw + 2, vh + 2, '#E8A449');
  px(ctx, vx, vy, vw, vh, '#1E1B2B');

  ctx.save();
  ctx.beginPath();
  ctx.rect(vx, vy, vw, vh);
  ctx.clip();

  if (kind === 'courier') {
    // Twilight Smalltown street with skyline silhouettes, warm glowing shop window, and clipped road dashes
    px(ctx, vx, vy, vw, 34, '#262843');
    px(ctx, vx, vy + 18, vw, 16, '#332C4A');
    const scroll = (frame * 8) % 88;
    const shopX = vx + ((66 - scroll + 88) % 88) - 10;
    px(ctx, shopX, vy + 11, 22, 23, '#4B323A');
    px(ctx, shopX + 3, vy + 15, 16, 10, '#F7C978');
    px(ctx, shopX + 10, vy + 15, 2, 10, '#4B323A');
    // Streetlamp glow
    const lampX = vx + ((22 - scroll + 88) % 88);
    px(ctx, lampX, vy + 6, 2, 28, '#191624');
    px(ctx, lampX - 2, vy + 5, 6, 3, '#FFE29C');
    // Street asphalt & strictly clipped dashed lane lines
    px(ctx, vx, vy + 34, vw, 28, '#23212E');
    px(ctx, vx, vy + 34, vw, 2, '#3C374D');
    for (let i = 0; i < 5; i++) {
      const dx = ((i * 22 - frame * 6) % 96 + 96) % 96 - 8;
      px(ctx, vx + dx, vy + 49, 10, 2, '#787285');
    }
    // Bike wheels & frame + hero rider
    const bounce = frame % 2 === 0 ? 0 : -1;
    // Rear & front wheels (rounded pixel rings)
    for (const wx of [vx + 28, vx + 52]) {
      px(ctx, wx - 4, vy + 37, 8, 8, '#14121A');
      px(ctx, wx - 3, vy + 38, 6, 6, '#7C8399');
      px(ctx, wx - 2, vy + 39, 4, 4, '#23212E');
    }
    // Bike frame & handlebars
    px(ctx, vx + 30, vy + 35 + bounce, 20, 2, '#4EA87E');
    px(ctx, vx + 48, vy + 28 + bounce, 2, 9, '#62BF94');
    px(ctx, vx + 46, vy + 27 + bounce, 5, 2, '#D5D1DE');
    // Parcel rack box
    px(ctx, vx + 22, vy + 27 + bounce, 11, 8, '#17131C');
    px(ctx, vx + 23, vy + 28 + bounce, 9, 6, '#D4A36A');
    px(ctx, vx + 25, vy + 30 + bounce, 5, 2, '#F5EFE6');
    // Hero torso + cap + outline
    px(ctx, vx + 36, vy + 23 + bounce, 10, 12, '#17131C');
    px(ctx, vx + 37, vy + 24 + bounce, 8, 10, '#D98838');
    px(ctx, vx + 37, vy + 15 + bounce, 8, 8, '#F5C9A3');
    px(ctx, vx + 42, vy + 18 + bounce, 1, 2, '#17131C');
    px(ctx, vx + 36, vy + 13 + bounce, 11, 3, '#4EA87E');
  } else if (kind === 'barista') {
    // Warm Corner Cafe interior with espresso machine, warm pendant lights & hero pouring coffee
    px(ctx, vx, vy, vw, 38, '#3B282A');
    // Pendant lamps
    px(ctx, vx + 20, vy, 2, 8, '#1B141A');
    px(ctx, vx + 16, vy + 8, 10, 4, '#E8A449');
    px(ctx, vx + 62, vy, 2, 8, '#1B141A');
    px(ctx, vx + 58, vy + 8, 10, 4, '#E8A449');
    // Espresso machine
    px(ctx, vx + 10, vy + 20, 18, 18, '#6B7285');
    px(ctx, vx + 13, vy + 24, 12, 6, '#3B4052');
    px(ctx, vx + 17, vy + 32, 4, 4, '#F5EFE6');
    // Hero in cafe apron
    const bob = frame % 2 === 0 ? 0 : -1;
    px(ctx, vx + 40, vy + 15 + bob, 10, 10, '#2C1D24');
    px(ctx, vx + 42, vy + 18 + bob, 7, 6, '#F5C9A3');
    px(ctx, vx + 38, vy + 25 + bob, 14, 14, '#537CD6');
    px(ctx, vx + 40, vy + 27 + bob, 10, 12, '#4EA87E'); // barista apron
    // Wooden cafe counter
    px(ctx, vx, vy + 38, vw, 24, '#7D4A31');
    px(ctx, vx, vy + 38, vw, 3, '#A86A48');
    // Steaming cup on counter
    px(ctx, vx + 60, vy + 32, 6, 6, '#F5EFE6');
    px(ctx, vx + 62, vy + 26 - (frame % 3), 1, 4, 'rgba(255,245,232,0.8)');
    px(ctx, vx + 64, vy + 24 - ((frame + 1) % 3), 1, 4, 'rgba(255,245,232,0.6)');
  } else {
    // Live Smalltown Poker Club — hanging club lamp, emerald felt, cards & chips!
    px(ctx, vx, vy, vw, vh, '#211B2B');
    // Hanging warm brass lamp & light cone
    px(ctx, vx + 42, vy, 4, 7, '#14101A');
    px(ctx, vx + 34, vy + 7, 20, 6, '#E8A449');
    ctx.fillStyle = 'rgba(255, 214, 128, 0.16)';
    ctx.beginPath();
    ctx.moveTo(vx + 34, vy + 13);
    ctx.lineTo(vx + 54, vy + 13);
    ctx.lineTo(vx + 76, vy + 52);
    ctx.lineTo(vx + 12, vy + 52);
    ctx.closePath();
    ctx.fill();
    // Emerald felt poker table arc
    px(ctx, vx + 6, vy + 34, 76, 26, '#4D2B1F');
    px(ctx, vx + 10, vy + 37, 68, 22, '#1A5C44');
    // Board cards & chips in center
    const cardShift = frame % 2 === 0 ? 0 : -1;
    px(ctx, vx + 28, vy + 43, 6, 8, '#F5EFE6');
    px(ctx, vx + 36, vy + 43, 6, 8, '#F5EFE6');
    px(ctx, vx + 44, vy + 43, 6, 8, '#F5EFE6');
    px(ctx, vx + 55, vy + 45 + cardShift, 5, 3, '#D95F59');
    px(ctx, vx + 55, vy + 42 + cardShift, 5, 3, '#E8A449');
    // Hero silhouette across table
    px(ctx, vx + 39, vy + 18, 10, 9, '#2C1D24');
    px(ctx, vx + 41, vy + 21, 6, 5, '#F5C9A3');
    px(ctx, vx + 37, vy + 27, 14, 9, '#537CD6');
  }

  ctx.restore();
}

export function ensureRoomTextures(scene: Phaser.Scene): RoomSpriteSet {
  const frames: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
  return {
    shell: makePixelCanvas(scene, 'pl2_room_shell', ROOM_W, ROOM_H, drawRoomShell),
    bedT1: makePixelCanvas(scene, 'pl2_bed_t1', ROOM_W, ROOM_H, (c) => drawBed(c, 1)),
    bedT2: makePixelCanvas(scene, 'pl2_bed_t2', ROOM_W, ROOM_H, (c) => drawBed(c, 2)),
    decorT1: makePixelCanvas(scene, 'pl2_decor_t1', ROOM_W, ROOM_H, (c) => drawDecor(c, 1, 0)),
    decorT2: frames.map((f) =>
      makePixelCanvas(scene, `pl2_decor_t2_${f}`, ROOM_W, ROOM_H, (c) => drawDecor(c, 2, f)),
    ) as [string, string, string, string],
    chairT1: makePixelCanvas(scene, 'pl2_chair_t1', ROOM_W, ROOM_H, (c) => drawChair(c, 1)),
    chairT2: makePixelCanvas(scene, 'pl2_chair_t2', ROOM_W, ROOM_H, (c) => drawChair(c, 2)),
    deskT1: makePixelCanvas(scene, 'pl2_desk_t1', ROOM_W, ROOM_H, (c) => drawDesk(c, 1)),
    deskT2: makePixelCanvas(scene, 'pl2_desk_t2', ROOM_W, ROOM_H, (c) => drawDesk(c, 2)),
    pcT1Off: makePixelCanvas(scene, 'pl2_pc_t1_off', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, 'off', 0)),
    pcT1Study: [
      makePixelCanvas(scene, 'pl2_pc_t1_study_0', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, 'study', 0)),
      makePixelCanvas(scene, 'pl2_pc_t1_study_1', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, 'study', 1)),
    ],
    pcT1Poker: [
      makePixelCanvas(scene, 'pl2_pc_t1_poker_0', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, 'poker', 0)),
      makePixelCanvas(scene, 'pl2_pc_t1_poker_1', ROOM_W, ROOM_H, (c) => drawComputer(c, 1, 'poker', 1)),
    ],
    pcT2Off: makePixelCanvas(scene, 'pl2_pc_t2_off', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, 'off', 0)),
    pcT2Study: [
      makePixelCanvas(scene, 'pl2_pc_t2_study_0', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, 'study', 0)),
      makePixelCanvas(scene, 'pl2_pc_t2_study_1', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, 'study', 1)),
    ],
    pcT2Poker: [
      makePixelCanvas(scene, 'pl2_pc_t2_poker_0', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, 'poker', 0)),
      makePixelCanvas(scene, 'pl2_pc_t2_poker_1', ROOM_W, ROOM_H, (c) => drawComputer(c, 2, 'poker', 1)),
    ],
    parcel: makePixelCanvas(scene, 'pl2_parcel', ROOM_W, ROOM_H, drawParcel),
    sunbeams: makePixelCanvas(scene, 'pl2_sunbeams', ROOM_W, ROOM_H, drawSunbeams),
    eveningTint: makePixelCanvas(scene, 'pl2_evening_tint', ROOM_W, ROOM_H, drawEveningTint),
    charIdle: frames.map((f) =>
      makePixelCanvas(scene, `pl2_char_idle_${f}`, ROOM_W, ROOM_H, (c) => drawSeatedHero(c, 'idle', f)),
    ) as [string, string, string, string],
    charStudy: frames.map((f) =>
      makePixelCanvas(scene, `pl2_char_study_${f}`, ROOM_W, ROOM_H, (c) => drawSeatedHero(c, 'study', f)),
    ) as [string, string, string, string],
    charRest: frames.map((f) =>
      makePixelCanvas(scene, `pl2_char_rest_${f}`, ROOM_W, ROOM_H, (c) => drawRestingHero(c, f)),
    ) as [string, string, string, string],
    charEat: frames.map((f) =>
      makePixelCanvas(scene, `pl2_char_eat_${f}`, ROOM_W, ROOM_H, (c) => drawEatingHero(c, f)),
    ) as [string, string, string, string],
    vignetteCourier: frames.map((f) =>
      makePixelCanvas(scene, `pl2_vig_courier_${f}`, ROOM_W, ROOM_H, (c) =>
        drawOffHomeVignette(c, 'courier', f),
      ),
    ) as [string, string, string, string],
    vignetteBarista: frames.map((f) =>
      makePixelCanvas(scene, `pl2_vig_barista_${f}`, ROOM_W, ROOM_H, (c) =>
        drawOffHomeVignette(c, 'barista', f),
      ),
    ) as [string, string, string, string],
    vignetteLiveClub: frames.map((f) =>
      makePixelCanvas(scene, `pl2_vig_live_${f}`, ROOM_W, ROOM_H, (c) =>
        drawOffHomeVignette(c, 'live_club', f),
      ),
    ) as [string, string, string, string],
  };
}

export function resolveRoomSpriteKeys(
  sprites: RoomSpriteSet,
  installed: Record<RoomSlotId, string>,
  category: ActivityCategory | 'idle',
  activeActivityId: string | null,
  animFrame: 0 | 1 | 2 | 3,
  hasOnlineComp: boolean,
  hasLiveComp: boolean,
) {
  const bedKey = installed.bed === 'bed_plush' ? sprites.bedT2 : sprites.bedT1;
  const decorKey =
    installed.decor === 'decor_aquarium' ? sprites.decorT2[animFrame] : sprites.decorT1;
  const chairKey = installed.chair === 'chair_ergo' ? sprites.chairT2 : sprites.chairT1;
  const deskKey = installed.desk === 'desk_walnut' ? sprites.deskT2 : sprites.deskT1;

  const pcPulse: 0 | 1 = animFrame % 2 === 0 ? 0 : 1;
  const pcMode: 'off' | 'study' | 'poker' = hasOnlineComp
    ? 'poker'
    : category === 'study'
      ? 'study'
      : 'off';

  const isDual = installed.computer === 'pc_dual_rig';
  const pcKey = isDual
    ? pcMode === 'poker'
      ? sprites.pcT2Poker[pcPulse]
      : pcMode === 'study'
        ? sprites.pcT2Study[pcPulse]
        : sprites.pcT2Off
    : pcMode === 'poker'
      ? sprites.pcT1Poker[pcPulse]
      : pcMode === 'study'
        ? sprites.pcT1Study[pcPulse]
        : sprites.pcT1Off;

  // Determine whether hero is physically away from the apartment (working a shift or at a live poker club)
  const isAwayWork = category === 'work';
  const isAwayLiveClub = hasLiveComp;
  const heroInRoom = !isAwayWork && !isAwayLiveClub;

  let charKey = sprites.charIdle[animFrame];
  if (category === 'study' || hasOnlineComp) {
    charKey = sprites.charStudy[animFrame];
  } else if (category === 'rest') {
    charKey = sprites.charRest[animFrame];
  } else if (category === 'eat') {
    charKey = sprites.charEat[animFrame];
  }

  let vignetteKey: string | null = null;
  if (isAwayLiveClub) {
    vignetteKey = sprites.vignetteLiveClub[animFrame];
  } else if (isAwayWork) {
    vignetteKey =
      activeActivityId === 'work_barista'
        ? sprites.vignetteBarista[animFrame]
        : sprites.vignetteCourier[animFrame];
  }

  return { bedKey, decorKey, chairKey, deskKey, pcKey, charKey, heroInRoom, vignetteKey };
}
