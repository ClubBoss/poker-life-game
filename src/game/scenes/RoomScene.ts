import Phaser from 'phaser';
import {
  ensureRoomTextures,
  resolveRoomSpriteKeys,
  type RoomSpriteSet,
} from '../assets/pixelRoomRenderer';
import { ROOM_SPRITE_FILES, resolveEquipmentVisual } from '../assets/spriteCatalog';
import { isActivityOffHome } from '../../core/progression/effects';
import {
  gameBridge,
  type RoomHotspotId,
  type RoomViewModel,
} from '../bridge/gameBridge';

const STAGE_W = 576;
const STAGE_H = 448;

interface DustMote {
  rect: Phaser.GameObjects.Rectangle;
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
}

/**
 * Interactive 16-bit Isometric Living Room Scene (576x448, pixelArt nearest-neighbor).
 * Loads verified local transparent RGBA PNG sprites from /assets/sprites/ with automatic
 * fallback to the modular procedural pixelRoomRenderer if any image asset fails to load.
 */
export class RoomScene extends Phaser.Scene {
  private usePngMode = false;
  private fallbackSprites: RoomSpriteSet | null = null;

  private bedImg!: Phaser.GameObjects.Image;
  private decorImg!: Phaser.GameObjects.Image;
  private chairImg!: Phaser.GameObjects.Image;
  private heroImg!: Phaser.GameObjects.Image;
  private deskImg!: Phaser.GameObjects.Image;
  private pcImg!: Phaser.GameObjects.Image;
  private parcelImg!: Phaser.GameObjects.Image;

  private glowDecor!: Phaser.GameObjects.Ellipse;
  private glowScreen!: Phaser.GameObjects.Ellipse;
  private eveningWash!: Phaser.GameObjects.Rectangle;

  private vignetteFrame!: Phaser.GameObjects.Rectangle;
  private vignetteImg!: Phaser.GameObjects.Image;
  private vignetteTint!: Phaser.GameObjects.Rectangle;

  private hotspotHint!: Phaser.GameObjects.Text;
  private dustMotes: DustMote[] = [];

  private currentVm: RoomViewModel | null = null;
  private animClockMs = 0;
  private fallbackFrame: 0 | 1 | 2 | 3 = 0;
  private fallbackAccumMs = 0;
  private pulseMs = 0;
  private pulseTarget: Phaser.GameObjects.Image | null = null;
  private baseTints = new Map<Phaser.GameObjects.Image, number | undefined>();
  private unsubscribe?: () => void;

  constructor() {
    super('RoomScene');
  }

  preload(): void {
    for (const [key, url] of Object.entries(ROOM_SPRITE_FILES)) {
      if (!this.textures.exists(key)) {
        this.load.image(key, url);
      }
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#14111D');

    const criticalKeys = ['room_shell', 'bed_t1', 'desk_t1', 'chair_t1', 'pc_t1', 'decor_t1', 'hero_idle'];
    this.usePngMode = criticalKeys.every((k) => this.textures.exists(k));

    if (this.usePngMode) {
      this.buildPngDiorama();
    } else {
      this.buildProceduralFallback();
    }

    this.createAmbientMotes();
    this.createOffHomeVignetteLayer();
    this.createHotspotHint();

    this.unsubscribe = gameBridge.subscribeRoom((vm) => {
      this.applyViewModel(vm);
    });

    const cleanup = () => {
      this.unsubscribe?.();
      this.unsubscribe = undefined;
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private buildPngDiorama(): void {
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2 + 4;

    // 1. Isometric room shell
    this.add.image(cx, cy, 'room_shell').setDepth(10);

    // Subtle warm aquarium / lantern ambient floor bounce
    this.glowDecor = this.add
      .ellipse(166, 286, 108, 48, 0x4ee8d0, 0)
      .setDepth(18)
      .setBlendMode(Phaser.BlendModes.ADD);

    // 2. Bed / Daybed along back-right window wall
    this.bedImg = this.add
      .image(366, 272, 'bed_t1')
      .setOrigin(0.5, 0.82)
      .setDepth(22);

    // 3. Left-wall Decor (Side Stand / Reef Aquarium / Trophy Stand)
    this.decorImg = this.add
      .image(170, 284, 'decor_t1')
      .setOrigin(0.5, 0.82)
      .setDepth(26);

    // 4. Desk Chair tucked over the center rug
    this.chairImg = this.add
      .image(244, 344, 'chair_t1')
      .setOrigin(0.5, 0.82)
      .setDepth(32);

    // 5. Expressive Protagonist Alex (position & depth adapt to idle/study/rest/eat)
    this.heroImg = this.add
      .image(250, 340, 'hero_idle')
      .setOrigin(0.5, 0.84)
      .setDepth(38);

    // 6. Study / Grinder Desk in front-center
    this.deskImg = this.add
      .image(304, 382, 'desk_t1')
      .setOrigin(0.5, 0.82)
      .setDepth(44);

    // 7. Computer / Dual-Screen Rig atop the desk
    this.pcImg = this.add
      .image(308, 326, 'pc_t1')
      .setOrigin(0.5, 0.82)
      .setDepth(50);

    // Subtle monitor glow on study / online poker
    this.glowScreen = this.add
      .ellipse(296, 312, 84, 52, 0xe8a449, 0)
      .setDepth(52)
      .setBlendMode(Phaser.BlendModes.ADD);

    // 8. Delivery parcel near wooden left doorway
    this.parcelImg = this.add
      .image(118, 336, 'parcel_box')
      .setOrigin(0.5, 0.85)
      .setDepth(56)
      .setVisible(false);

    // 9. Soft evening atmosphere tint
    this.eveningWash = this.add
      .rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0x16102b, 0)
      .setDepth(60);

    // Interactive room hotspots (real command routing via gameBridge)
    this.registerHotspot(this.bedImg, 'bed', 'Bed · Rest');
    this.registerHotspot(this.decorImg, 'decor', 'Decor · Room Shop');
    this.registerHotspot(this.deskImg, 'desk', 'Desk · Study');
    this.registerHotspot(this.pcImg, 'computer', 'Rig · Online Poker');
    this.registerHotspot(this.heroImg, 'hero', 'Alex · Condition & Meals');

    // Left wooden apartment doorway interactive zone (generous touch target, zero overlap with decor)
    const doorZone = this.add
      .zone(92, 266, 76, 136)
      .setDepth(58)
      .setInteractive({ useHandCursor: true });
    doorZone.on('pointerover', () => this.showHint('Door · Work & Live Club', 102, 194));
    doorZone.on('pointerout', () => this.hideHint());
    doorZone.on('pointerdown', () => {
      this.flashHotspotFeedback(96, 268);
      gameBridge.publishHotspotSelect('door');
    });
  }

  private applyItemTint(target: Phaser.GameObjects.Image, tint?: number): void {
    this.baseTints.set(target, tint);
    if (tint !== undefined) {
      target.setTint(tint);
    } else {
      target.clearTint();
    }
  }

  private registerHotspot(
    target: Phaser.GameObjects.Image,
    id: RoomHotspotId,
    label: string,
  ): void {
    target.setInteractive({ useHandCursor: true });
    target.on('pointerover', () => {
      target.setTint(0xfff1d6);
      this.showHint(label, target.x, target.y - target.displayHeight * 0.72);
    });
    target.on('pointerout', () => {
      const base = this.baseTints.get(target);
      if (base !== undefined) target.setTint(base);
      else target.clearTint();
      this.hideHint();
    });
    target.on('pointerdown', () => {
      this.flashHotspotFeedback(target.x, target.y - 24);
      gameBridge.publishHotspotSelect(id);
    });
  }

  private flashHotspotFeedback(x: number, y: number): void {
    if (this.currentVm?.reducedMotion) return;
    const ring = this.add
      .circle(x, y, 10, 0xe8a449, 0.28)
      .setStrokeStyle(2, 0xf6c978, 0.85)
      .setDepth(75);
    this.tweens.add({
      targets: ring,
      scale: 2.3,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private buildProceduralFallback(): void {
    const sprites = ensureRoomTextures(this);
    this.fallbackSprites = sprites;
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2;
    const s = 2;

    this.add.image(cx, cy, sprites.shell).setScale(s).setDepth(10);
    this.bedImg = this.add.image(cx, cy, sprites.bedT1).setScale(s).setDepth(20);
    this.decorImg = this.add.image(cx, cy, sprites.decorT1).setScale(s).setDepth(25);
    this.chairImg = this.add.image(cx, cy, sprites.chairT1).setScale(s).setDepth(30);
    this.heroImg = this.add.image(cx, cy, sprites.charIdle[0]).setScale(s).setDepth(35);
    this.deskImg = this.add.image(cx, cy, sprites.deskT1).setScale(s).setDepth(40);
    this.pcImg = this.add.image(cx, cy, sprites.pcT1Off).setScale(s).setDepth(45);
    this.parcelImg = this.add.image(cx, cy, sprites.parcel).setScale(s).setDepth(55).setVisible(false);
    this.glowDecor = this.add.ellipse(160, 280, 60, 30, 0x4ee8d0, 0).setDepth(18);
    this.glowScreen = this.add.ellipse(300, 310, 60, 30, 0xe8a449, 0).setDepth(52);
    this.eveningWash = this.add.rectangle(cx, cy, STAGE_W, STAGE_H, 0x16102b, 0).setDepth(60);
  }

  private createAmbientMotes(): void {
    const positions = [
      { x: 210, y: 178 },
      { x: 244, y: 204 },
      { x: 278, y: 230 },
      { x: 328, y: 196 },
      { x: 374, y: 214 },
      { x: 256, y: 268 },
      { x: 312, y: 254 },
    ];
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]!;
      const rect = this.add
        .rectangle(p.x, p.y, 3, 3, 0xffe4a8, 0.34)
        .setDepth(64);
      this.dustMotes.push({
        rect,
        baseX: p.x,
        baseY: p.y,
        phase: i * 1.17,
        speed: 0.7 + (i % 3) * 0.25,
      });
    }
  }

  private createOffHomeVignetteLayer(): void {
    this.vignetteTint = this.add
      .rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0x0d0a16, 0.86)
      .setDepth(78)
      .setVisible(false);
    this.vignetteFrame = this.add
      .rectangle(STAGE_W / 2, STAGE_H / 2, 476, 360, 0x221b2d, 1)
      .setStrokeStyle(3, 0xe8a449, 0.65)
      .setDepth(79)
      .setVisible(false);
    const defaultKey = this.textures.exists('vignette_courier')
      ? 'vignette_courier'
      : this.fallbackSprites?.vignetteCourier[0] ?? 'room_shell';
    this.vignetteImg = this.add
      .image(STAGE_W / 2, STAGE_H / 2, defaultKey)
      .setDepth(80)
      .setVisible(false);
  }

  private createHotspotHint(): void {
    this.hotspotHint = this.add
      .text(STAGE_W / 2, 24, '', {
        fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#F7EFE4',
        backgroundColor: '#191524',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5, 1)
      .setDepth(95)
      .setVisible(false);
  }

  private showHint(label: string, x: number, y: number): void {
    if (!this.hotspotHint) return;
    if (this.vignetteImg.visible) return;
    const clampedX = Phaser.Math.Clamp(x, 110, STAGE_W - 110);
    const clampedY = Phaser.Math.Clamp(y, 44, STAGE_H - 20);
    this.hotspotHint.setText(label).setPosition(clampedX, clampedY).setVisible(true);
  }

  private hideHint(): void {
    this.hotspotHint?.setVisible(false);
  }

  private applyViewModel(vm: RoomViewModel): void {
    if (!this.sys || !this.bedImg?.scene) {
      this.unsubscribe?.();
      this.unsubscribe = undefined;
      return;
    }
    const prevSlot = this.currentVm?.justInstalledSlot;
    this.currentVm = vm;

    if (vm.justInstalledSlot && vm.justInstalledSlot !== prevSlot && !vm.reducedMotion) {
      this.pulseMs = 1100;
      switch (vm.justInstalledSlot) {
        case 'bed':
          this.pulseTarget = this.bedImg;
          break;
        case 'desk':
          this.pulseTarget = this.deskImg;
          break;
        case 'chair':
          this.pulseTarget = this.chairImg;
          break;
        case 'computer':
          this.pulseTarget = this.pcImg;
          break;
        case 'decor':
          this.pulseTarget = this.decorImg;
          break;
        default:
          this.pulseTarget = null;
      }
    }

    this.renderCurrentVisuals();
  }

  private renderCurrentVisuals(): void {
    const vm = this.currentVm;
    if (!vm || !this.sys || !this.bedImg?.scene) return;

    if (!this.usePngMode && this.fallbackSprites) {
      this.renderProceduralFallback(vm);
      return;
    }

    const eq = vm.installedEquipment;

    // 1. Modular Furniture Textures via authoritative spriteCatalog (truthful Tier 1/2/3 mapping)
    const bedVis = resolveEquipmentVisual(eq.bed);
    this.bedImg.setTexture(bedVis.textureKey);
    this.bedImg.setPosition(366, bedVis.tier >= 2 ? 274 : 272);
    this.applyItemTint(this.bedImg, bedVis.phaserTint);

    const deskVis = resolveEquipmentVisual(eq.desk);
    this.deskImg.setTexture(deskVis.textureKey);
    this.deskImg.setPosition(304, deskVis.tier >= 2 ? 384 : 382);
    this.applyItemTint(this.deskImg, deskVis.phaserTint);

    const chairVis = resolveEquipmentVisual(eq.chair);
    this.chairImg.setTexture(chairVis.textureKey);
    this.chairImg.setPosition(244, chairVis.tier >= 2 ? 348 : 344);
    this.applyItemTint(this.chairImg, chairVis.phaserTint);

    const pcVis = resolveEquipmentVisual(eq.computer);
    this.pcImg.setTexture(pcVis.textureKey);
    this.pcImg.setPosition(pcVis.tier >= 2 ? 306 : 308, deskVis.tier >= 2 ? 320 : 326);
    this.applyItemTint(this.pcImg, pcVis.phaserTint);

    const decorVis = resolveEquipmentVisual(eq.decor);
    const decorKey = this.textures.exists(decorVis.textureKey) ? decorVis.textureKey : 'decor_t1';
    this.decorImg.setTexture(decorKey);
    this.decorImg.setPosition(decorKey === 'decor_t1' ? 168 : 172, decorKey === 'decor_t2' ? 286 : 284);
    this.applyItemTint(this.decorImg, decorVis.phaserTint);

    // Ambient glow matching installed decor
    if (decorKey === 'decor_t2') {
      this.glowDecor.setFillStyle(0x46e6cc, 0.16);
    } else if (decorKey === 'decor_t3') {
      this.glowDecor.setFillStyle(0xf2b04d, 0.18);
    } else {
      this.glowDecor.setFillStyle(0x46e6cc, 0);
    }

    // Delivery parcel visibility
    this.parcelImg.setVisible(vm.hasPendingDelivery);

    // Evening / late-night subtle lighting mood
    const isNight = vm.clockHour >= 21 || vm.clockHour < 6;
    this.eveningWash.setAlpha(isNight ? 0.14 : 0);

    // 2. Hero Presence vs Off-Home Camera Mode
    // Invariant: NEVER show hero at home while working offsite, walking/eating out, or at live club.
    // Default cameraMode === 'room' keeps the room visible & fully interactive while hero is absent.
    const isActivityAway = vm.activeActivityId
      ? isActivityOffHome(vm.activeActivityId)
      : vm.activeCategory === 'work';
    const isLiveClub = vm.hasLiveCompetition;
    const isOffHome = isActivityAway || isLiveClub;
    const showFollowVignette = isOffHome && vm.cameraMode === 'follow';

    if (isOffHome) {
      this.heroImg.setVisible(false);
      this.heroImg.disableInteractive();
      this.glowScreen.setAlpha(0);

      if (showFollowVignette) {
        this.hideHint();
        let vignetteKey = 'vignette_courier';
        if (isLiveClub) {
          vignetteKey = 'vignette_live_club';
        } else if (vm.activeActivityId === 'work_barista' || vm.activeActivityId === 'eat_cafe_lunch') {
          vignetteKey = 'vignette_barista';
        } else if (vm.activeActivityId === 'work_night_ledger') {
          vignetteKey = 'vignette_office';
        }

        this.vignetteTint.setVisible(true);
        this.vignetteFrame.setVisible(true);
        this.vignetteImg.setTexture(vignetteKey).setVisible(true);
      } else {
        this.vignetteTint.setVisible(false);
        this.vignetteFrame.setVisible(false);
        this.vignetteImg.setVisible(false);
      }
    } else {
      this.vignetteTint.setVisible(false);
      this.vignetteFrame.setVisible(false);
      this.vignetteImg.setVisible(false);
      this.heroImg.setVisible(true);
      this.heroImg.setInteractive({ useHandCursor: true });

      const isStudyOrOnline = vm.activeCategory === 'study' || vm.hasOnlineCompetition;
      if (vm.activeCategory === 'rest') {
        this.heroImg
          .setTexture('hero_rest')
          .setPosition(366, 250)
          .setDepth(28);
        this.glowScreen.setAlpha(0);
      } else if (vm.activeCategory === 'eat') {
        this.heroImg
          .setTexture('hero_eat')
          .setPosition(344, 272)
          .setDepth(28);
        this.glowScreen.setAlpha(0);
      } else if (isStudyOrOnline) {
        this.heroImg
          .setTexture('hero_study')
          .setPosition(262, 336)
          .setDepth(38);
        this.glowScreen.setFillStyle(vm.hasOnlineCompetition ? 0x52c48c : 0xe8a449, 0.2);
      } else {
        this.heroImg
          .setTexture('hero_idle')
          .setPosition(248, 344)
          .setDepth(38);
        this.glowScreen.setAlpha(0.05);
      }
    }
  }

  private renderProceduralFallback(vm: RoomViewModel): void {
    const sprites = this.fallbackSprites;
    if (!sprites) return;
    const resolved = resolveRoomSpriteKeys(
      sprites,
      vm.installedEquipment,
      vm.activeCategory,
      vm.activeActivityId,
      this.fallbackFrame,
      vm.hasOnlineCompetition,
      vm.hasLiveCompetition,
    );
    this.bedImg.setTexture(resolved.bedKey);
    this.decorImg.setTexture(resolved.decorKey);
    this.chairImg.setTexture(resolved.chairKey);
    this.deskImg.setTexture(resolved.deskKey);
    this.pcImg.setTexture(resolved.pcKey);
    this.parcelImg.setVisible(vm.hasPendingDelivery);
    const isNight = vm.clockHour >= 21 || vm.clockHour < 6;
    this.eveningWash.setAlpha(isNight ? 0.14 : 0);

    if (resolved.vignetteKey && vm.cameraMode === 'follow') {
      this.heroImg.setVisible(false);
      this.vignetteTint.setVisible(true);
      this.vignetteFrame.setVisible(false);
      this.vignetteImg.setTexture(resolved.vignetteKey).setScale(2).setVisible(true);
    } else {
      this.vignetteTint.setVisible(false);
      this.vignetteFrame.setVisible(false);
      this.vignetteImg.setVisible(false);
      this.heroImg.setVisible(resolved.heroInRoom);
      if (resolved.heroInRoom) this.heroImg.setTexture(resolved.charKey);
    }
  }

  update(_time: number, delta: number): void {
    const vm = this.currentVm;
    if (!vm) return;

    if (vm.reducedMotion) {
      for (const m of this.dustMotes) m.rect.setVisible(false);
      if (this.pulseTarget) {
        this.pulseTarget.setScale(this.usePngMode ? 1 : 2);
        this.pulseTarget = null;
      }
      return;
    }

    this.animClockMs += delta;

    // Fallback frame ticker
    if (!this.usePngMode) {
      this.fallbackAccumMs += delta;
      if (this.fallbackAccumMs >= 320) {
        this.fallbackAccumMs = 0;
        this.fallbackFrame = ((this.fallbackFrame + 1) % 4) as 0 | 1 | 2 | 3;
        this.renderCurrentVisuals();
      }
    }

    // Subtle organic motion on PNG hero & ambient glows
    if (this.usePngMode) {
      const t = this.animClockMs / 1000;
      const isActivityAway = vm.activeActivityId
        ? isActivityOffHome(vm.activeActivityId)
        : vm.activeCategory === 'work';
      const isOffHome = isActivityAway || vm.hasLiveCompetition;
      const showingVignette = isOffHome && vm.cameraMode === 'follow';

      if (!isOffHome && this.heroImg.visible) {
        const isStudyOrOnline = vm.activeCategory === 'study' || vm.hasOnlineCompetition;
        if (vm.activeCategory === 'rest') {
          this.heroImg.y = 250 + Math.sin(t * 1.4) * 1.1;
        } else if (vm.activeCategory === 'eat') {
          this.heroImg.y = 272 + Math.sin(t * 2.4) * 1.3;
        } else if (isStudyOrOnline) {
          this.heroImg.y = 336 + Math.sin(t * 6.0) * 0.9;
          this.glowScreen.setAlpha(0.15 + Math.sin(t * 3.8) * 0.06);
        } else {
          this.heroImg.y = 344 + Math.sin(t * 1.9) * 1.2;
        }
      }

      if (vm.hasPendingDelivery && this.parcelImg.visible) {
        this.parcelImg.y = 336 + Math.sin(t * 3.2) * 2.0;
      }

      // Gentle sunbeam dust motes remain visible whenever viewing the room (even while Alex is away)
      for (const m of this.dustMotes) {
        m.rect.setVisible(!showingVignette);
        if (!showingVignette) {
          m.rect.x = m.baseX + Math.sin(t * m.speed + m.phase) * 7;
          m.rect.y = m.baseY + Math.cos(t * (m.speed * 0.8) + m.phase) * 5;
          m.rect.setAlpha(0.18 + (Math.sin(t * 1.4 + m.phase) + 1) * 0.14);
        }
      }
    }

    // Newly installed furniture celebration pulse
    if (this.pulseMs > 0 && this.pulseTarget) {
      this.pulseMs = Math.max(0, this.pulseMs - delta);
      const baseScale = this.usePngMode ? 1 : 2;
      const boost = Math.sin((this.pulseMs / 1100) * Math.PI * 3) * 0.06;
      this.pulseTarget.setScale(baseScale + boost);
      if (this.pulseMs === 0) {
        this.pulseTarget.setScale(baseScale);
        this.pulseTarget = null;
      }
    }
  }
}
