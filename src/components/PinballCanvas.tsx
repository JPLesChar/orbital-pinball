import React, { useEffect, useRef, useState } from 'react';
import { PinballEngine } from '../game/physics';
import { renderPinballTable } from '../game/renderer';
import { TABLE_HEIGHT, TABLE_WIDTH } from '../game/tableLayout';
import { TableHUDState } from '../game/types';
import { getLastInitials, INITIALS_MAX_LENGTH } from '../game/storage';

interface PinballCanvasProps {
  engineRef: React.MutableRefObject<PinballEngine>;
  hud: TableHUDState;
  qualifiesForHighScore: boolean;
  hasSavedScore: boolean;
  saveConfirmationText?: string | null;
  onStartGame: () => void;
  onResumeGame: () => void;
  onSaveScore: (initials: string) => void;
  onFlipperDown: (side: 'left' | 'right') => void;
  onFlipperUp: (side: 'left' | 'right') => void;
  onPlungerStart: () => void;
  onPlungerRelease: () => void;
}

export const PinballCanvas: React.FC<PinballCanvasProps> = ({
  engineRef,
  hud,
  qualifiesForHighScore,
  hasSavedScore,
  saveConfirmationText,
  onStartGame,
  onResumeGame,
  onSaveScore,
  onFlipperDown,
  onFlipperUp,
  onPlungerStart,
  onPlungerRelease,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [initials, setInitials] = useState<string>(() => getLastInitials());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = TABLE_WIDTH * dpr;
    canvas.height = TABLE_HEIGHT * dpr;

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      ctx.save();
      ctx.scale(dpr, dpr);
      renderPinballTable(ctx, engineRef.current, (now - startTime) / 1000);
      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [engineRef]);

  // Direct canvas pointer controls for touch & mouse
  const activePointerSides = useRef<Map<number, 'left' | 'right' | 'plunger'>>(new Map());

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.gameState !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    e.currentTarget.setPointerCapture(e.pointerId);

    // Right shooter lane area when ball is waiting to launch
    if (hud.ballInShooter && relX > 0.85 && relY > 0.5) {
      activePointerSides.current.set(e.pointerId, 'plunger');
      onPlungerStart();
      return;
    }

    const side = relX < 0.5 ? 'left' : 'right';
    activePointerSides.current.set(e.pointerId, side);
    onFlipperDown(side);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const role = activePointerSides.current.get(e.pointerId);
    if (!role) return;
    activePointerSides.current.delete(e.pointerId);
    if (role === 'plunger') {
      onPlungerRelease();
    } else {
      onFlipperUp(role);
    }
  };

  const handleInitialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveScore(initials);
  };

  return (
    <div className="relative flex items-center justify-center rounded-2xl border-2 border-slate-700/80 bg-[#0A0F1A] p-1.5 shadow-2xl">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        className="block h-full w-full max-h-[calc(100dvh-11rem)] lg:max-h-[calc(100dvh-5.5rem)] aspect-[520/860] rounded-xl touch-none select-none cursor-pointer"
      />

      {/* End-of-Ball Bonus Summary Toast */}
      {hud.bonusSummary && hud.gameState === 'PLAYING' && (
        <div className="pointer-events-none absolute inset-x-6 top-1/3 rounded-xl border border-amber-500/40 bg-[#0B111E]/95 p-4 text-center shadow-2xl">
          <div className="font-display text-lg font-bold tracking-wide text-amber-400">
            Ball Bonus Tally
          </div>
          <div className="mt-1 font-mono text-sm text-slate-300 tabular-nums">
            {hud.bonusSummary.baseBonus.toLocaleString()} × {hud.bonusSummary.multiplier}X
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            +{hud.bonusSummary.total.toLocaleString()}
          </div>
        </div>
      )}

      {/* Title Menu Overlay */}
      {hud.gameState === 'TITLE_MENU' && (
        <div className="absolute inset-1.5 flex flex-col items-center justify-center rounded-xl bg-[#090D16]/88 p-6 text-center backdrop-blur-xs">
          <p className="text-xs font-medium tracking-wide text-amber-400">
            Cosmic Arcade Pinball
          </p>
          <h1 className="mt-1.5 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-100 text-balance">
            Orbital Vanguard
          </h1>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-300">
            Launch into orbit, complete fleet missions, trigger multiball, and claim the top pilot rank.
          </p>

          <div className="mt-6 w-full max-w-xs rounded-lg border border-slate-800 bg-[#111827]/90 p-3.5 text-left text-xs text-slate-300 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Left Flipper</span>
              <span className="font-mono text-slate-200">Z / Left Arrow / Tap Left</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Right Flippers</span>
              <span className="font-mono text-slate-200">/ / Right Arrow / Tap Right</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Plunger Launch</span>
              <span className="font-mono text-slate-200">Hold &amp; Release Space</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Nudge Table</span>
              <span className="font-mono text-slate-200">X / Up Arrow</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="mt-6 rounded-lg bg-amber-500 px-8 py-3 text-sm font-bold text-slate-950 shadow-lg transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            Start Game
          </button>
        </div>
      )}

      {/* Paused Overlay */}
      {hud.gameState === 'PAUSED' && (
        <div className="absolute inset-1.5 flex flex-col items-center justify-center rounded-xl bg-[#090D16]/88 p-6 text-center backdrop-blur-xs">
          <h2 className="font-display text-3xl font-bold tracking-wide text-slate-100">
            Mission Paused
          </h2>
          <p className="mt-2 font-mono text-sm text-amber-400 tabular-nums">
            Current Score: {hud.score.toLocaleString()}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={onResumeGame}
              className="rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Resume Game
            </button>
            <button
              type="button"
              onClick={onStartGame}
              className="rounded-lg border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-700"
            >
              Restart
            </button>
          </div>
        </div>
      )}

      {/* Game Over & High Score Entry Overlay */}
      {hud.gameState === 'GAME_OVER' && (
        <div className="absolute inset-1.5 flex flex-col items-center justify-center rounded-xl bg-[#090D16]/92 p-6 text-center backdrop-blur-xs">
          <p className="text-xs font-medium text-amber-400">Mission Complete</p>
          <h2 className="mt-1 font-display text-4xl font-bold tracking-wide text-slate-100">
            Game Over
          </h2>

          <div className="mt-4 font-mono text-3xl font-bold text-amber-400 tabular-nums">
            {hud.score.toLocaleString()}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-300">
            <span>Rank: {hud.rank}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {hud.mission.completedCount} Missions Cleared
            </span>
          </div>

          {qualifiesForHighScore && !hasSavedScore && (
            <form
              onSubmit={handleInitialsSubmit}
              className="mt-5 w-full max-w-xs rounded-xl border border-amber-500/40 bg-[#111827] p-4"
            >
              <label
                htmlFor="pilot-initials"
                className="block text-xs font-semibold text-amber-300"
              >
                New Top 10 Record — Enter Pilot Initials
              </label>
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  id="pilot-initials"
                  type="text"
                  maxLength={INITIALS_MAX_LENGTH}
                  value={initials}
                  onChange={(e) =>
                    setInitials(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, INITIALS_MAX_LENGTH)
                    )
                  }
                  className="w-24 rounded-lg border border-slate-700 bg-[#080C14] px-3 py-2 text-center font-mono text-lg font-bold tracking-widest text-amber-400 uppercase focus:border-amber-500 focus:outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  Save Score
                </button>
              </div>
            </form>
          )}

          {hasSavedScore && (
            <p className="mt-4 max-w-xs text-xs font-semibold text-emerald-400">
              {saveConfirmationText || 'Score recorded in the Hall of Fame.'}
            </p>
          )}

          <button
            type="button"
            onClick={onStartGame}
            className="mt-6 rounded-lg bg-slate-100 px-7 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-white"
          >
            Play Again
          </button>
        </div>
      )}
    </div>
  );
};
