import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { ROOM_H, ROOM_W } from '../../game/assets/pixelRoomRenderer';
import { RoomScene } from '../../game/scenes/RoomScene';
import { TABLE_H, TABLE_W, TableScene } from '../../game/scenes/TableScene';

interface PhaserCanvasHostProps {
  mode: 'room' | 'table';
  testId: string;
  className?: string;
}

/**
 * Isolated Phaser lifecycle mount. Creates exactly one Phaser.Game instance per mount,
 * uses crisp pixel-art Canvas rendering (fast and reliable across mobile & headless Chromium),
 * and disposes cleanly on unmount without coupling authoritative state to the renderer.
 */
export function PhaserCanvasHost({ mode, testId, className = '' }: PhaserCanvasHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const width = mode === 'room' ? ROOM_W : TABLE_W;
    const height = mode === 'room' ? ROOM_H : TABLE_H;

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width,
      height,
      pixelArt: mode === 'room',
      antialias: mode === 'table',
      backgroundColor: '#14131A',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width,
        height,
      },
      scene: mode === 'room' ? [RoomScene] : [TableScene],
      banner: false,
      audio: { noAudio: true },
    });

    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
  }, [mode]);

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      className={`w-full overflow-hidden rounded-xl bg-[#14131A] ${mode === 'room' ? 'pixelated' : ''} ${className}`}
      style={{
        aspectRatio: mode === 'room' ? `${ROOM_W} / ${ROOM_H}` : `${TABLE_W} / ${TABLE_H}`,
      }}
    />
  );
}
