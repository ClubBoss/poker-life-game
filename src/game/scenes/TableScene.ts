import Phaser from 'phaser';
import type { Card, SchoolId } from '../../core/types';
import { gameBridge, type TableViewModel } from '../bridge/gameBridge';

export const TABLE_W = 360;
export const TABLE_H = 244;

const SCHOOL_HEX: Record<SchoolId, number> = {
  pressure: 0xd95f59,
  control: 0x4ea87e,
  adaptive: 0x5b9bd5,
};

function parseHexColor(hex: string | undefined, fallback: number): number {
  if (!hex) return fallback;
  const cleaned = hex.replace('#', '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function rankLabel(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  if (rank === 10) return '10';
  return String(rank);
}

function suitLabel(suit: Card['suit']): { symbol: string; color: string } {
  switch (suit) {
    case 'h':
      return { symbol: '♥', color: '#C63434' };
    case 'd':
      return { symbol: '♦', color: '#C63434' };
    case 's':
      return { symbol: '♠', color: '#181A24' };
    case 'c':
      return { symbol: '♣', color: '#181A24' };
  }
}

function formatShortAction(action: string): string {
  switch (action) {
    case 'fold':
      return 'FOLD';
    case 'check':
      return 'CHECK';
    case 'call':
      return 'CALL';
    case 'bet':
      return 'BET';
    case 'raise':
      return 'RAISE';
    case 'all_in':
      return 'ALL-IN';
    case 'post_sb':
      return 'SB';
    case 'post_bb':
      return 'BB';
    default:
      return '';
  }
}

function getInitials(name: string, isHero: boolean): string {
  if (isHero) return 'YOU';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export class TableScene extends Phaser.Scene {
  private layerGroup!: Phaser.GameObjects.Container;
  private unsubscribe?: () => void;

  constructor() {
    super('TableScene');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#14121C');
    this.layerGroup = this.add.container(0, 0);

    this.drawEmptyTable('online');

    this.unsubscribe = gameBridge.subscribeTable((vm) => {
      this.renderTable(vm);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.unsubscribe?.();
    });
  }

  private drawEmptyTable(environment: 'online' | 'live'): void {
    this.layerGroup.removeAll(true);
    const g = this.add.graphics();

    // Subtle overhead warm room table shadow
    g.fillStyle(0x0b0911, 0.72);
    g.fillRoundedRect(42, 46, 276, 158, 76);

    // Outer mahogany or dark walnut rail with bevel
    const railOuter = environment === 'live' ? 0x522c1f : 0x3a2a38;
    const railHighlight = environment === 'live' ? 0x87503a : 0x624d63;
    const feltBase = environment === 'live' ? 0x164c38 : 0x174546;
    const feltGlow = environment === 'live' ? 0x1f6249 : 0x1f595a;
    const feltLine = environment === 'live' ? 0x358265 : 0x397c7e;

    g.fillStyle(railOuter, 1);
    g.fillRoundedRect(44, 40, 272, 156, 74);
    g.lineStyle(2, railHighlight, 0.9);
    g.strokeRoundedRect(45, 41, 270, 154, 73);

    // Brass / warm trim inner lip
    g.lineStyle(1, 0xc79557, 0.45);
    g.strokeRoundedRect(54, 50, 252, 136, 63);

    // Main felt surface
    g.fillStyle(feltBase, 1);
    g.fillRoundedRect(55, 51, 250, 134, 62);

    // Soft center overhead lamp highlight on felt
    g.fillStyle(feltGlow, 0.52);
    g.fillEllipse(TABLE_W / 2, 118, 198, 92);

    // Inner betting line
    g.lineStyle(1, feltLine, 0.65);
    g.strokeRoundedRect(69, 64, 222, 108, 48);

    this.layerGroup.add(g);
  }

  private drawCard(x: number, y: number, card: Card | null, small = false): void {
    const w = small ? 19 : 27;
    const h = small ? 27 : 37;
    const g = this.add.graphics();

    // Subtle card drop shadow
    g.fillStyle(0x0b0a10, 0.48);
    g.fillRoundedRect(x - w / 2 + 1, y - h / 2 + 1.5, w, h, 3.5);

    if (!card) {
      g.fillStyle(0x3a2a4d, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3.5);
      g.lineStyle(1, 0xc99c6d, 0.85);
      g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3.5);
      g.lineStyle(1, 0x6b528c, 0.75);
      g.strokeRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 2);
      g.fillStyle(0xe8a449, 0.55);
      g.fillCircle(x, y, small ? 1.8 : 2.5);
      this.layerGroup.add(g);
      return;
    }

    g.fillStyle(0xfbf7f0, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3.5);
    g.lineStyle(1, 0x26212c, 0.85);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3.5);
    this.layerGroup.add(g);

    const suit = suitLabel(card.suit);
    const txt = this.add
      .text(x, y - (small ? 5.5 : 7), rankLabel(card.rank), {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: small ? '10px' : '13px',
        fontStyle: 'bold',
        color: suit.color,
      })
      .setOrigin(0.5);
    const sTxt = this.add
      .text(x, y + (small ? 5.5 : 7), suit.symbol, {
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: small ? '10.5px' : '14px',
        color: suit.color,
      })
      .setOrigin(0.5);

    this.layerGroup.add([txt, sTxt]);
  }

  private drawPotPlaque(potChips: number): void {
    const g = this.add.graphics();
    const px = TABLE_W / 2;
    const py = 80;

    g.fillStyle(0x14121c, 0.78);
    g.fillRoundedRect(px - 54, py - 10, 108, 20, 10);
    g.lineStyle(1, 0xe8a449, 0.55);
    g.strokeRoundedRect(px - 54, py - 10, 108, 20, 10);

    // Mini chip icon
    g.fillStyle(0xe8a449, 1);
    g.fillCircle(px - 42, py, 4.5);
    g.lineStyle(1, 0xfbf7f0, 0.85);
    g.strokeCircle(px - 42, py, 2.5);

    this.layerGroup.add(g);

    const potText = this.add
      .text(px + 6, py, `POT ${potChips} CH`, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#F7D08A',
      })
      .setOrigin(0.5);
    this.layerGroup.add(potText);
  }

  private renderTable(vm: TableViewModel): void {
    if (!this.sys || !this.layerGroup?.scene) {
      this.unsubscribe?.();
      this.unsubscribe = undefined;
      return;
    }
    this.drawEmptyTable(vm.environment);
    this.drawPotPlaque(vm.potChips);

    // Community board cards (5 clean slots)
    const startBoardX = TABLE_W / 2 - 60;
    for (let i = 0; i < 5; i++) {
      const cx = startBoardX + i * 30;
      const card = vm.board[i] ?? null;
      if (card) {
        this.drawCard(cx, 121, card, false);
      } else {
        const slot = this.add.graphics();
        slot.fillStyle(0x0f3225, 0.35);
        slot.fillRoundedRect(cx - 13.5, 121 - 18.5, 27, 37, 3.5);
        slot.lineStyle(1, 0x3b7a62, 0.45);
        slot.strokeRoundedRect(cx - 13.5, 121 - 18.5, 27, 37, 3.5);
        this.layerGroup.add(slot);
      }
    }

    // Balanced seat coordinates with comfortable card clearance
    const seatCoords: { x: number; y: number; cardDx: number; cardDy: number; badgeDy: number }[] =
      vm.format === 'hu'
        ? [
            { x: 180, y: 217, cardDx: 0, cardDy: -35, badgeDy: -56 }, // Hero bottom
            { x: 180, y: 24, cardDx: 0, cardDy: 34, badgeDy: 54 }, // Rival top
          ]
        : [
            { x: 180, y: 217, cardDx: 0, cardDy: -35, badgeDy: -56 }, // Seat 0 Hero bottom
            { x: 48, y: 173, cardDx: 55, cardDy: 0, badgeDy: -22 }, // Seat 1 bottom-left
            { x: 48, y: 66, cardDx: 55, cardDy: 0, badgeDy: 22 }, // Seat 2 top-left
            { x: 180, y: 24, cardDx: 0, cardDy: 34, badgeDy: 54 }, // Seat 3 top-center
            { x: 312, y: 66, cardDx: -55, cardDy: 0, badgeDy: 22 }, // Seat 4 top-right
            { x: 312, y: 173, cardDx: -55, cardDy: 0, badgeDy: -22 }, // Seat 5 bottom-right
          ];

    vm.seats.forEach((seat, idx) => {
      const pos = seatCoords[idx] ?? seatCoords[0];
      const { x: sx, y: sy, cardDx, cardDy } = pos;
      const boxW = 86;
      const boxH = 32;
      const g = this.add.graphics();

      // Active-actor amber halo
      if (seat.isActiveActor && !seat.folded) {
        g.fillStyle(0xe8a449, 0.18);
        g.fillRoundedRect(sx - boxW / 2 - 3, sy - boxH / 2 - 3, boxW + 6, boxH + 6, 9);
        g.lineStyle(2, 0xe8a449, 1);
        g.strokeRoundedRect(sx - boxW / 2 - 2, sy - boxH / 2 - 2, boxW + 4, boxH + 4, 8);
      }

      const bgColor = seat.folded ? 0x1a1822 : seat.isHero ? 0x282336 : 0x22202e;
      const borderColor = seat.allIn
        ? 0xe8a449
        : seat.folded
          ? 0x433e4f
          : SCHOOL_HEX[seat.school];

      g.fillStyle(bgColor, seat.folded ? 0.72 : 0.97);
      g.fillRoundedRect(sx - boxW / 2, sy - boxH / 2, boxW, boxH, 7);
      g.lineStyle(1.5, borderColor, seat.folded ? 0.45 : 0.95);
      g.strokeRoundedRect(sx - boxW / 2, sy - boxH / 2, boxW, boxH, 7);

      // Left circular portrait medallion
      const avX = sx - boxW / 2 + 13;
      const avY = sy;
      const avatarFill = seat.folded
        ? 0x322f3c
        : parseHexColor(seat.avatarColor, seat.isHero ? 0xe8a449 : SCHOOL_HEX[seat.school]);
      const avatarRing = seat.folded
        ? 0x524c5c
        : parseHexColor(seat.accentColor, 0xf7d08a);

      g.fillStyle(avatarFill, seat.folded ? 0.55 : 0.95);
      g.fillCircle(avX, avY, 9.5);
      g.lineStyle(1, avatarRing, seat.folded ? 0.4 : 0.9);
      g.strokeCircle(avX, avY, 9.5);

      this.layerGroup.add(g);

      const initialsTxt = this.add
        .text(avX, avY, getInitials(seat.name, seat.isHero), {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: seat.isHero ? '6.5px' : '8px',
          fontStyle: 'bold',
          color: seat.folded ? '#9A9086' : '#14121C',
        })
        .setOrigin(0.5);

      const shortName = seat.isHero ? seat.name.slice(0, 7) : seat.name.split(' ')[0].slice(0, 8);
      const textLeft = sx - boxW / 2 + 27;

      const nameTxt = this.add
        .text(textLeft, sy - 6, shortName, {
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: seat.folded ? '#8D857E' : '#F8F3EC',
        })
        .setOrigin(0, 0.5);

      const stackColor = seat.folded ? '#78716A' : seat.allIn ? '#F7D08A' : '#E8A449';
      const stackLabel = seat.folded
        ? 'FOLDED'
        : seat.allIn
          ? 'ALL-IN'
          : `${seat.stackChips} ch`;

      const stackTxt = this.add
        .text(textLeft, sy + 6, stackLabel, {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '9.5px',
          fontStyle: seat.allIn ? 'bold' : 'normal',
          color: stackColor,
        })
        .setOrigin(0, 0.5);

      this.layerGroup.add([initialsTxt, nameTxt, stackTxt]);

      // Dealer button
      if (seat.isDealer) {
        const dg = this.add.graphics();
        dg.fillStyle(0xf8f3eb, 1);
        dg.fillCircle(sx + boxW / 2 - 2, sy - boxH / 2 + 1, 6.5);
        dg.lineStyle(1.2, 0x181620, 1);
        dg.strokeCircle(sx + boxW / 2 - 2, sy - boxH / 2 + 1, 6.5);
        const dTxt = this.add
          .text(sx + boxW / 2 - 2, sy - boxH / 2 + 1, 'D', {
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '8.5px',
            fontStyle: 'bold',
            color: '#181620',
          })
          .setOrigin(0.5);
        this.layerGroup.add([dg, dTxt]);
      }

      // Action state badge positioned strictly away from hole cards and dealer puck
      const shortAct = formatShortAction(seat.lastActionLabel);
      if (seat.isActiveActor && shortAct && !seat.folded) {
        const ag = this.add.graphics();
        const isCenterTopOrBottom = Math.abs(sx - TABLE_W / 2) < 10;
        const badgeX = isCenterTopOrBottom ? sx - boxW / 2 - 26 : sx;
        const badgeY = isCenterTopOrBottom
          ? sy
          : sy < TABLE_H / 2
            ? sy - boxH / 2 - 9
            : sy + boxH / 2 + 9;
        const badgeFill =
          shortAct === 'ALL-IN' || shortAct === 'RAISE' || shortAct === 'BET'
            ? 0xe8a449
            : 0x2c2839;
        const badgeTextCol =
          shortAct === 'ALL-IN' || shortAct === 'RAISE' || shortAct === 'BET'
            ? '#14121C'
            : '#F5EFE6';
        ag.fillStyle(badgeFill, 0.96);
        ag.fillRoundedRect(badgeX - 20, badgeY - 6.5, 40, 13, 6);
        ag.lineStyle(1, 0xffe8c8, 0.35);
        ag.strokeRoundedRect(badgeX - 20, badgeY - 6.5, 40, 13, 6);
        const aTxt = this.add
          .text(badgeX, badgeY, shortAct, {
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '7.5px',
            fontStyle: 'bold',
            color: badgeTextCol,
          })
          .setOrigin(0.5);
        this.layerGroup.add([ag, aTxt]);
      }

      // Hole cards for active (non-folded) seats
      if (!seat.folded) {
        const c1 = seat.holeCards ? seat.holeCards[0] : null;
        const c2 = seat.holeCards ? seat.holeCards[1] : null;
        this.drawCard(sx + cardDx - 10.5, sy + cardDy, c1, true);
        this.drawCard(sx + cardDx + 10.5, sy + cardDy, c2, true);
      }
    });
  }
}
