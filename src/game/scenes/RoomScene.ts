import Phaser from 'phaser';
import {
  ensureRoomTextures,
  resolveRoomSpriteKeys,
  ROOM_H,
  ROOM_W,
  type RoomSpriteSet,
} from '../assets/pixelRoomRenderer';
import { gameBridge, type RoomViewModel } from '../bridge/gameBridge';

export class RoomScene extends Phaser.Scene {
  private sprites!: RoomSpriteSet;
  private shellImg!: Phaser.GameObjects.Image;
  private bedImg!: Phaser.GameObjects.Image;
  private decorImg!: Phaser.GameObjects.Image;
  private chairImg!: Phaser.GameObjects.Image;
  private charImg!: Phaser.GameObjects.Image;
  private deskImg!: Phaser.GameObjects.Image;
  private pcImg!: Phaser.GameObjects.Image;
  private parcelImg!: Phaser.GameObjects.Image;
  private sunImg!: Phaser.GameObjects.Image;
  private dustMotes: { g: Phaser.GameObjects.Rectangle; baseX: number; baseY: number; phase: number }[] = [];

  private currentVm: RoomViewModel | null = null;
  private animFrame: 0 | 1 = 0;
  private animAccumMs = 0;
  private unsubscribe?: () => void;

  constructor() {
    super('RoomScene');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#14131A');
    this.sprites = ensureRoomTextures(this);

    const cx = ROOM_W / 2;
    const cy = ROOM_H / 2;

    // Depth-sorted modular isometric layers for true occlusion
    this.shellImg = this.add.image(cx, cy, this.sprites.shell).setDepth(10);
    this.bedImg = this.add.image(cx, cy, this.sprites.bedT1).setDepth(20);
    this.decorImg = this.add.image(cx, cy, this.sprites.decorT1).setDepth(25);
    this.chairImg = this.add.image(cx, cy, this.sprites.chairT1).setDepth(30);
    this.charImg = this.add.image(cx, cy, this.sprites.charIdle0).setDepth(40);
    this.deskImg = this.add.image(cx, cy, this.sprites.deskT1).setDepth(50);
    this.pcImg = this.add.image(cx, cy, this.sprites.pcT1Off).setDepth(60);
    this.parcelImg = this.add
      .image(cx, cy, this.sprites.parcel)
      .setDepth(65)
      .setVisible(false);
    this.sunImg = this.add.image(cx, cy, this.sprites.sunbeams).setDepth(80);

    // Subtle sunlit dust motes
    const moteCoords: [number, number][] = [
      [112, 118],
      [136, 134],
      [98, 146],
      [154, 152],
      [126, 162],
    ];
    this.dustMotes = moteCoords.map(([x, y], idx) => ({
      g: this.add.rectangle(x, y, 2, 2, 0xffe8a3, 0.55).setDepth(85),
      baseX: x,
      baseY: y,
      phase: idx * 1.4,
    }));

    this.unsubscribe = gameBridge.subscribeRoom((vm) => {
      this.currentVm = vm;
      this.applyViewModel();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.unsubscribe?.();
    });
  }

  private applyViewModel(): void {
    if (!this.currentVm || !this.sprites) return;
    const keys = resolveRoomSpriteKeys(
      this.sprites,
      this.currentVm.installedEquipment,
      this.currentVm.activeCategory,
      this.animFrame,
      this.currentVm.hasOnlineCompetition,
    );

    this.bedImg.setTexture(keys.bedKey);
    this.decorImg.setTexture(keys.decorKey);
    this.chairImg.setTexture(keys.chairKey);
    this.deskImg.setTexture(keys.deskKey);
    this.pcImg.setTexture(keys.pcKey);
    this.charImg.setTexture(keys.charKey);

    // Character rests ON TOP of bed (depth 22), eats/works in front (depth 62), or sits behind desk (depth 40)
    if (this.currentVm.activeCategory === 'rest') {
      this.charImg.setDepth(22);
    } else if (this.currentVm.activeCategory === 'work') {
      this.charImg.setDepth(64);
    } else if (this.currentVm.activeCategory === 'eat') {
      this.charImg.setDepth(35);
    } else {
      this.charImg.setDepth(40);
    }

    this.parcelImg.setVisible(this.currentVm.hasPendingDelivery);
  }

  update(_time: number, delta: number): void {
    const clampedDt = Math.min(delta, 50);
    const reduced = this.currentVm?.reducedMotion ?? false;
    if (reduced) return;

    this.animAccumMs += clampedDt;
    const frameInterval =
      this.currentVm?.activeCategory === 'study' || this.currentVm?.activeCategory === 'work'
        ? 420
        : 760;

    if (this.animAccumMs >= frameInterval) {
      this.animAccumMs = 0;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
      this.applyViewModel();
    }

    const sec = _time * 0.0012;
    for (const m of this.dustMotes) {
      m.g.x = m.baseX + Math.sin(sec + m.phase) * 3.5;
      m.g.y = m.baseY + Math.cos(sec * 0.8 + m.phase) * 2.5;
      m.g.alpha = 0.28 + 0.32 * Math.sin(sec * 1.4 + m.phase);
    }
  }
}
