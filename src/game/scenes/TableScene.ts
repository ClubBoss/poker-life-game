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
      return { symbol: '♥', color: '#C83737' };
    case 'd':
      return { symbol: '♦', color: '#C83737' };
    case 's':
      return { symbol: '♠', color: '#1A1C24' };
    case 'c':
      return { symbol: '♣', color: '#1A1C24' };
  }
}

export class TableScene extends Phaser.Scene {
  private layerGroup!: Phaser.GameObjects.Container;
  private unsubscribe?: () => void;

  constructor() {
    super('TableScene');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#171620');
    this.layerGroup = this.add.container(0, 0);

    this.drawEmptyTable();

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

  private drawEmptyTable(): void {
    this.layerGroup.removeAll(true);
    const g = this.add.graphics();
    // Mahogany wooden outer rail
    g.fillStyle(0x47281e, 1);
    g.fillRoundedRect(46, 42, 268, 154, 72);
    g.lineStyle(2, 0x734433, 1);
    g.strokeRoundedRect(46, 42, 268, 154, 72);
    // Deep emerald felt
    g.fillStyle(0x164a37, 1);
    g.fillRoundedRect(56, 52, 248, 134, 62);
    g.lineStyle(1, 0x2c6e56, 0.7);
    g.strokeRoundedRect(68, 64, 224, 110, 50);
    this.layerGroup.add(g);
  }

  private drawCard(x: number, y: number, card: Card | null, small = false): void {
    const w = small ? 18 : 26;
    const h = small ? 26 : 36;
    const g = this.add.graphics();

    if (!card) {
      g.fillStyle(0x3a2d4c, 1);
      g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);
      g.lineStyle(1, 0x9c7b63, 0.9);
      g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3);
      g.lineStyle(1, 0x624d7d, 0.7);
      g.strokeRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 2);
      this.layerGroup.add(g);
      return;
    }

    g.fillStyle(0xf9f4ec, 1);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    g.lineStyle(1, 0x29242e, 0.8);
    g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 3);
    this.layerGroup.add(g);

    const suit = suitLabel(card.suit);
    const txt = this.add
      .text(x, y - (small ? 4 : 6), rankLabel(card.rank), {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: small ? '9px' : '12px',
        fontStyle: 'bold',
        color: suit.color,
      })
      .setOrigin(0.5);
    const sTxt = this.add
      .text(x, y + (small ? 5 : 8), suit.symbol, {
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: small ? '9px' : '12px',
        color: suit.color,
      })
      .setOrigin(0.5);

    this.layerGroup.add([txt, sTxt]);
  }

  private renderTable(vm: TableViewModel): void {
    this.drawEmptyTable();

    // Pot chip indicator
    const potText = this.add
      .text(TABLE_W / 2, 82, `POT  ${vm.potChips} CHIPS`, {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#F7D08A',
      })
      .setOrigin(0.5);
    this.layerGroup.add(potText);

    // Community board cards (up to 5 slots)
    const startBoardX = TABLE_W / 2 - 58;
    for (let i = 0; i < 5; i++) {
      const cx = startBoardX + i * 29;
      const card = vm.board[i] ?? null;
      if (card) {
        this.drawCard(cx, 120, card, false);
      } else {
        const slot = this.add.graphics();
        slot.lineStyle(1, 0x3b7a62, 0.45);
        slot.strokeRoundedRect(cx - 13, 120 - 18, 26, 36, 3);
        this.layerGroup.add(slot);
      }
    }

    // Well-spaced seat coordinates with clear margins around felt & cards
    const seatCoords: { x: number; y: number; cardDx: number; cardDy: number }[] =
      vm.format === 'hu'
        ? [
            { x: 180, y: 218, cardDx: 0, cardDy: -33 }, // Hero bottom
            { x: 180, y: 24, cardDx: 0, cardDy: 32 }, // Rival top
          ]
        : [
            { x: 180, y: 218, cardDx: 0, cardDy: -33 }, // Seat 0 Hero bottom
            { x: 46, y: 172, cardDx: 52, cardDy: 0 }, // Seat 1 bottom-left
            { x: 46, y: 66, cardDx: 52, cardDy: 0 }, // Seat 2 top-left
            { x: 180, y: 24, cardDx: 0, cardDy: 32 }, // Seat 3 top-center
            { x: 314, y: 66, cardDx: -52, cardDy: 0 }, // Seat 4 top-right
            { x: 314, y: 172, cardDx: -52, cardDy: 0 }, // Seat 5 bottom-right
          ];

    vm.seats.forEach((seat, idx) => {
      const pos = seatCoords[idx] ?? seatCoords[0];
      const { x: sx, y: sy, cardDx, cardDy } = pos;
      const g = this.add.graphics();

      if (seat.isActiveActor) {
        g.lineStyle(2, 0xe8a449, 1);
        g.strokeRoundedRect(sx - 40, sy - 17, 80, 34, 8);
      }

      g.fillStyle(seat.folded ? 0x1e1d26 : 0x262432, seat.folded ? 0.72 : 0.96);
      g.fillRoundedRect(sx - 38, sy - 15, 76, 30, 7);
      g.lineStyle(1.5, SCHOOL_HEX[seat.school], seat.folded ? 0.35 : 0.95);
      g.strokeRoundedRect(sx - 38, sy - 15, 76, 30, 7);
      this.layerGroup.add(g);

      const shortName = seat.isHero ? `${seat.name} (You)` : seat.name.split(' ')[0];
      const nameTxt = this.add
        .text(sx, sy - 5, shortName, {
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: seat.folded ? '#7E7872' : '#F5EFE6',
        })
        .setOrigin(0.5);

      const stackTxt = this.add
        .text(sx, sy + 7, `${seat.stackChips} ch`, {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '9px',
          color: seat.folded ? '#6A6560' : '#E8A449',
        })
        .setOrigin(0.5);

      this.layerGroup.add([nameTxt, stackTxt]);

      if (seat.isDealer) {
        const dg = this.add.graphics();
        dg.fillStyle(0xf5efe6, 1);
        dg.fillCircle(sx + 34, sy - 13, 6.5);
        dg.lineStyle(1, 0x1b1922, 1);
        dg.strokeCircle(sx + 34, sy - 13, 6.5);
        const dTxt = this.add
          .text(sx + 34, sy - 13, 'D', {
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '9px',
            fontStyle: 'bold',
            color: '#181620',
          })
          .setOrigin(0.5);
        this.layerGroup.add([dg, dTxt]);
      }

      if (!seat.folded) {
        const c1 = seat.holeCards ? seat.holeCards[0] : null;
        const c2 = seat.holeCards ? seat.holeCards[1] : null;
        this.drawCard(sx + cardDx - 10, sy + cardDy, c1, true);
        this.drawCard(sx + cardDx + 10, sy + cardDy, c2, true);
      }
    });
  }
}
