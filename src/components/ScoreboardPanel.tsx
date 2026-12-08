import React from 'react';
import { Shield, Zap, AlertTriangle, Pause, Play } from 'lucide-react';
import { TableHUDState, HighScoreEntry } from '../game/types';
import { HighScoreTable } from './HighScoreTable';

interface ScoreboardPanelProps {
  hud: TableHUDState;
  highScores: HighScoreEntry[];
  highlightedScoreId: string | null;
  isGlobalSync: boolean;
  syncNotice?: string | null;
  onViewAllScores?: () => void;
  onResetScores: () => void;
  onRefreshScores: () => void;
  onFlipperDown: (side: 'left' | 'right') => void;
  onFlipperUp: (side: 'left' | 'right') => void;
  onPlungerStart: () => void;
  onPlungerRelease: () => void;
  onNudge: (dir: 'left' | 'right' | 'up') => void;
  onTogglePause: () => void;
}

export const ScoreboardPanel: React.FC<ScoreboardPanelProps> = ({
  hud,
  highScores,
  highlightedScoreId,
  isGlobalSync,
  syncNotice,
  onViewAllScores,
  onResetScores,
  onRefreshScores,
  onFlipperDown,
  onFlipperUp,
  onPlungerStart,
  onPlungerRelease,
  onNudge,
  onTogglePause,
}) => {
  const missionPct = Math.min(100, Math.round((hud.mission.progress / hud.mission.goal) * 100));
  const bestScore = highScores[0]?.score ?? 0;

  return (
    <aside className="flex flex-col gap-5 rounded-xl border border-slate-800 bg-[#111827] p-5 shadow-xl">
      {/* Dot-Matrix Score Readout */}
      <div className="rounded-lg border border-slate-800 bg-[#080C14] p-4">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Score</span>
          <span className="font-mono tabular-nums">Best {bestScore.toLocaleString()}</span>
        </div>

        <div className="mt-1 font-mono text-4xl font-bold tracking-tight text-amber-400 tabular-nums">
          {hud.score.toLocaleString()}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300 border-t border-slate-800/80 pt-2.5">
          <span className="font-mono tabular-nums">
            Ball {hud.ballNumber}/{hud.maxBalls}
            {hud.extraBalls > 0 ? ` (+${hud.extraBalls})` : ''}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono tabular-nums text-amber-300">
            {hud.overdriveTimer > 0 ? `${hud.multiplier * 2}X Overdrive` : `${hud.multiplier}X Bonus`}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-medium text-slate-200">{hud.rank}</span>
        </div>

        {(hud.calloutTimer > 0 || hud.comboCount >= 2 || hud.overdriveTimer > 0 || hud.skillShotActive) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs font-medium">
            <span className="text-sky-300 truncate">
              {hud.calloutTimer > 0
                ? hud.lastCallout
                : hud.skillShotActive
                  ? `Skill Shot Active: Lane ${['O', 'R', 'B'][hud.skillShotLane]}`
                  : hud.overdriveTimer > 0
                    ? `Weapon Overdrive: ${Math.ceil(hud.overdriveTimer)}s`
                    : ''}
            </span>
            {hud.comboCount >= 2 && (
              <span className="font-mono tabular-nums text-amber-300 shrink-0">
                {hud.comboCount}X Combo
              </span>
            )}
          </div>
        )}
      </div>

      {/* Active Mission & Fuel Tracker */}
      <div className="flex flex-col gap-2 pb-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">Current Mission</span>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            Completed: {hud.mission.completedCount}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-bold tracking-wide text-slate-100">
            {hud.mission.name}
          </h3>
          <span className="font-mono text-xs tabular-nums text-amber-400">
            {hud.mission.progress}/{hud.mission.goal}
          </span>
        </div>
        <p className="text-xs text-slate-400">{hud.mission.objective}</p>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-amber-500 transition-[width] duration-200"
            style={{ width: `${missionPct}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Reactor Fuel {hud.fuelLevel > 0 ? '(1.25X Active)' : '(Empty)'}
          </span>
          <span className="font-mono tabular-nums text-emerald-400">
            {Math.round(hud.fuelLevel)}%
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-[width] duration-200 ${
              hud.fuelLevel < 30 ? 'bg-red-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.round(hud.fuelLevel)}%` }}
          />
        </div>
      </div>

      {/* Ship Defense Systems (Non-Hue-Only Indicators) */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 ${
            hud.ballSaverTimer > 0
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-800 bg-slate-900/50 text-slate-500'
          }`}
        >
          <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">
            {hud.ballSaverTimer > 0 ? `Save ${Math.ceil(hud.ballSaverTimer)}s` : 'Save Off'}
          </span>
        </div>

        <div
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 ${
            hud.kickbackLit
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-800 bg-slate-900/50 text-slate-500'
          }`}
        >
          <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">
            {hud.kickbackLit ? 'Kick Ready' : 'Kick Spent'}
          </span>
        </div>

        <div
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 ${
            hud.isTilted
              ? 'border-red-500/50 bg-red-500/15 text-red-300'
              : hud.tiltWarnings > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-slate-800 bg-slate-900/50 text-slate-400'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate font-medium">
            {hud.isTilted ? 'TILT' : `Tilt ${hud.tiltWarnings}/3`}
          </span>
        </div>
      </div>

      {/* Interactive Cabinet Controls & Keyboard Legend */}
      <div className="flex flex-col gap-2.5 pb-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Cabinet Controls</span>
          {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-amber-300 transition-colors"
            >
              {hud.gameState === 'PAUSED' ? (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  Resume (P)
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  Pause (P)
                </>
              )}
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onPointerDown={() => onFlipperDown('left')}
            onPointerUp={() => onFlipperUp('left')}
            onPointerLeave={() => onFlipperUp('left')}
            className="rounded-lg border border-slate-700 bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 active:bg-amber-500 active:text-slate-950 transition-colors select-none"
          >
            L Flip (Z)
          </button>
          <button
            type="button"
            onClick={() => onNudge('up')}
            className="rounded-lg border border-slate-700 bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 active:bg-amber-500 active:text-slate-950 transition-colors select-none"
          >
            Nudge (X)
          </button>
          <button
            type="button"
            onPointerDown={onPlungerStart}
            onPointerUp={onPlungerRelease}
            onPointerLeave={onPlungerRelease}
            disabled={!hud.ballInShooter}
            className={`rounded-lg border py-2.5 text-xs font-semibold transition-colors select-none ${
              hud.ballInShooter
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300 active:bg-amber-500 active:text-slate-950'
                : 'border-slate-800 bg-slate-900/50 text-slate-600 cursor-not-allowed'
            }`}
          >
            Launch
          </button>
          <button
            type="button"
            onPointerDown={() => onFlipperDown('right')}
            onPointerUp={() => onFlipperUp('right')}
            onPointerLeave={() => onFlipperUp('right')}
            className="rounded-lg border border-slate-700 bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 active:bg-amber-500 active:text-slate-950 transition-colors select-none"
          >
            R Flip (/)
          </button>
        </div>
        <p className="text-[11px] text-slate-500">
          Keys: Z / Left Arrow · / / Right Arrow · Space to launch · X or Up Arrow to nudge
        </p>
      </div>

      {/* High Score Hall of Fame */}
      <HighScoreTable
        scores={highScores}
        highlightedId={highlightedScoreId}
        isGlobalSync={isGlobalSync}
        syncNotice={syncNotice}
        onViewAll={onViewAllScores}
        onResetScores={onResetScores}
        onRefreshScores={onRefreshScores}
        compact
      />
    </aside>
  );
};
