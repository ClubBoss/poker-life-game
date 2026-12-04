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
  private eveningImg!: Phaser.GameObjects.Image;
  private vignetteImg!: Phaser.GameObjects.Image;
  private dustMotes: { g: Phaser.GameObjects.Rectangle; baseX: number; baseY: number; phase: number }[] = [];

  private currentVm: RoomViewModel | null = null;
  private animFrame: 0 | 1 | 2 | 3 = 0;
  private animAccumMs = 0;
  private pulseMs = 0;
  private pulseTarget: Phaser.GameObjects.Image | null = null;
  private unsubscribe?: () => void;

  constructor() {
    super('RoomScene');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#14121C');
    this.sprites = ensureRoomTextures(this);

    const cx = ROOM_W / 2;
    const cy = ROOM_H / 2;

    // Depth-sorted modular isometric layers for true occlusion
    this.shellImg = this.add.image(cx, cy, this.sprites.shell).setDepth(10);
    this.bedImg = this.add.image(cx, cy, this.sprites.bedT1).setDepth(20);
    this.decorImg = this.add.image(cx, cy, this.sprites.decorT1).setDepth(25);
    this.chairImg = this.add.image(cx, cy, this.sprites.chairT1).setDepth(30);
    this.charImg = this.add.image(cx, cy, this.sprites.charIdle[0]).setDepth(40);
    this.deskImg = this.add.image(cx, cy, this.sprites.deskT1).setDepth(50);
    this.pcImg = this.add.image(cx, cy, this.sprites.pcT1Off).setDepth(60);
    this.parcelImg = this.add
      .image(cx, cy, this.sprites.parcel)
      .setDepth(65)
      .setVisible(false);
    this.sunImg = this.add.image(cx, cy, this.sprites.sunbeams).setDepth(80);
    this.eveningImg = this.add
      .image(cx, cy, this.sprites.eveningTint)
      .setDepth(82)
      .setAlpha(0);
    this.vignetteImg = this.add
      .image(cx, cy, this.sprites.vignetteCourier[0])
      .setDepth(95)
      .setVisible(false);

    // Subtle sunlit dust motes drifting across the golden window beams
    const moteCoords: [number, number][] = [
      [96, 108],
      [118, 122],
      [82, 134],
      [134, 140],
      [108, 150],
      [148, 118],
    ];
    this.dustMotes = moteCoords.map(([x, y], idx) => ({
      g: this.add.rectangle(x, y, 2, 2, 0xffe8a3, 0.5).setDepth(86),
      baseX: x,
      baseY: y,
      phase: idx * 1.25,
    }));

    this.unsubscribe = gameBridge.subscribeRoom((vm) => {
      const prevSlot = this.currentVm?.justInstalledSlot;
      this.currentVm = vm;
      if (vm.justInstalledSlot && vm.justInstalledSlot !== prevSlot && !vm.reducedMotion) {
        this.triggerInstallPulse(vm.justInstalledSlot);
      }
      this.applyViewModel();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.unsubscribe?.();
    });
  }

  private triggerInstallPulse(slot: string): void {
    const map: Record<string, Phaser.GameObjects.Image> = {
      bed: this.bedImg,
      decor: this.decorImg,
      chair: this.chairImg,
      desk: this.deskImg,
      computer: this.pcImg,
    };
    this.pulseTarget = map[slot] ?? null;
    this.pulseMs = this.pulseTarget ? 700 : 0;
  }

  private applyViewModel(): void {
    if (!this.currentVm || !this.sprites) return;
    const vm = this.currentVm;
    const keys = resolveRoomSpriteKeys(
      this.sprites,
      vm.installedEquipment,
      vm.activeCategory,
      vm.activeActivityId,
      this.animFrame,
      vm.hasOnlineCompetition,
      vm.hasLiveCompetition,
    );

    this.bedImg.setTexture(keys.bedKey);
    this.decorImg.setTexture(keys.decorKey);
    this.chairImg.setTexture(keys.chairKey);
    this.deskImg.setTexture(keys.deskKey);
    this.pcImg.setTexture(keys.pcKey);
    this.charImg.setTexture(keys.charKey);
    this.charImg.setVisible(keys.heroInRoom);

    if (keys.vignetteKey) {
      this.vignetteImg.setTexture(keys.vignetteKey).setVisible(true);
    } else {
      this.vignetteImg.setVisible(false);
    }

    // True depth occlusion: resting on bed (22), eating at side table (35), seated behind desk (40)
    if (vm.activeCategory === 'rest') {
      this.charImg.setDepth(22);
    } else if (vm.activeCategory === 'eat') {
      this.charImg.setDepth(35);
    } else {
      this.charImg.setDepth(40);
    }

    this.parcelImg.setVisible(vm.hasPendingDelivery);

    // Subtle real-clock time-of-day warmth (never darkens visibility)
    const hour = vm.clockHour;
    const isNight = hour < 6 || hour >= 20;
    const isGolden = hour >= 16 && hour < 20;
    this.sunImg.setAlpha(isNight ? 0.35 : isGolden ? 1.0 : 0.82);
    this.eveningImg.setAlpha(isNight ? 0.65 : isGolden ? 0.12 : 0.0);
  }

  update(_time: number, delta: number): void {
    const clampedDt = Math.min(delta, 50);
    const reduced = this.currentVm?.reducedMotion ?? false;

    // Gentle highlight pulse when an upgrade newly installs
    if (this.pulseMs > 0 && this.pulseTarget) {
      this.pulseMs = Math.max(0, this.pulseMs - clampedDt);
      if (this.pulseMs === 0) {
        this.pulseTarget.setAlpha(1);
        this.pulseTarget = null;
      } else {
        const wave = 0.78 + 0.22 * Math.sin(this.pulseMs * 0.03);
        this.pulseTarget.setAlpha(wave);
      }
    }

    if (reduced) return;

    this.animAccumMs += clampedDt;
    const fastLoop =
      this.currentVm?.activeCategory === 'study' ||
      this.currentVm?.activeCategory === 'work' ||
      this.currentVm?.activeCategory === 'competition';
    const frameInterval = fastLoop ? 320 : 620;

    if (this.animAccumMs >= frameInterval) {
      this.animAccumMs = 0;
      this.animFrame = ((this.animFrame + 1) % 4) as 0 | 1 | 2 | 3;
      this.applyViewModel();
    }

    const sec = _time * 0.0011;
    for (const m of this.dustMotes) {
      m.g.x = m.baseX + Math.sin(sec + m.phase) * 3.2;
      m.g.y = m.baseY + Math.cos(sec * 0.8 + m.phase) * 2.2;
      m.g.alpha = 0.24 + 0.34 * Math.sin(sec * 1.3 + m.phase);
    }
  }
}
