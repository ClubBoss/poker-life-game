import type Phaser from 'phaser';
import { useEffect, useRef, useState } from 'react';

const ROOM_STAGE_W = 576;
const ROOM_STAGE_H = 448;
const TABLE_STAGE_W = 360;
const TABLE_STAGE_H = 244;

interface PhaserCanvasHostProps {
  mode: 'room' | 'table';
  testId: string;
  className?: string;
}

/**
 * Isolated lazy-loaded Phaser lifecycle mount.
 * Dynamically imports Phaser and the requested scene so the initial JS entry chunk
 * stays lean, renders an instant cozy twilight placeholder while loading, guarantees
 * at most one live Phaser.Game instance per mount (even across rapid unmount/remount),
 * and disposes cleanly on unmount.
 */
export function PhaserCanvasHost({ mode, testId, className = '' }: PhaserCanvasHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [ready, setReady] = useState(false);

  const width = mode === 'room' ? ROOM_STAGE_W : TABLE_STAGE_W;
  const height = mode === 'room' ? ROOM_STAGE_H : TABLE_STAGE_H;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    let cancelled = false;
    setReady(false);

    void (async () => {
      const [{ default: PhaserLib }, sceneModule] = await Promise.all([
        import('phaser'),
        mode === 'room'
          ? import('../../game/scenes/RoomScene')
          : import('../../game/scenes/TableScene'),
      ]);

      if (cancelled || !containerRef.current) return;

      const SceneClass =
        mode === 'room'
          ? (sceneModule as typeof import('../../game/scenes/RoomScene')).RoomScene
          : (sceneModule as typeof import('../../game/scenes/TableScene')).TableScene;

      const game = new PhaserLib.Game({
        type: PhaserLib.CANVAS,
        parent: containerRef.current,
        width,
        height,
        pixelArt: mode === 'room',
        antialias: mode === 'table',
        backgroundColor: '#14131A',
        scale: {
          mode: PhaserLib.Scale.FIT,
          autoCenter: PhaserLib.Scale.CENTER_BOTH,
          width,
          height,
        },
        scene: [SceneClass],
        banner: false,
        audio: { noAudio: true },
      });

      gameRef.current = game;
      setReady(true);
    })();

    return () => {
      cancelled = true;
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [mode, width, height]);

  return (
    <div
      data-testid={testId}
      data-canvas-ready={ready ? 'true' : 'false'}
      className={`relative w-full overflow-hidden rounded-xl bg-[#161321] ${mode === 'room' ? 'pixelated' : ''} ${className}`}
      style={{
        aspectRatio: `${width} / ${height}`,
      }}
    >
      <div ref={containerRef} className="w-full h-full" />
      {!ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#1E1A2D] via-[#171423] to-[#13101B] text-[#BEB4A8]"
        >
          <div className="w-24 h-16 rounded-xl border border-[#FFE8C8]/12 bg-[#251E35]/70 shadow-[0_0_28px_rgba(232,164,73,0.12)] mb-2" />
          <span className="text-[11px] tracking-wide text-[#9A9086]">
            {mode === 'room' ? 'Warming up Smalltown room...' : 'Preparing poker felt...'}
          </span>
        </div>
      )}
    </div>
  );
}
