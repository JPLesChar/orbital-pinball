import React, { useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { HighScoreEntry } from '../game/types';

interface HighScoreTableProps {
  scores: HighScoreEntry[];
  highlightedId?: string | null;
  onResetScores: () => void;
  onRefreshScores?: () => void;
  onViewAll?: () => void;
  syncNotice?: string | null;
  isGlobalSync?: boolean;
  compact?: boolean;
}

export const HighScoreTable: React.FC<HighScoreTableProps> = ({
  scores,
  highlightedId,
  onResetScores,
  onRefreshScores,
  onViewAll,
  syncNotice,
  isGlobalSync = false,
  compact = false,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const visibleScores = compact ? scores.slice(0, 6) : scores;
  const hasMoreScores = compact && scores.length > 6;

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/90">
        <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
          High Score Hall of Fame
        </h2>

        {isGlobalSync ? (
          onRefreshScores ? (
            <button
              type="button"
              onClick={onRefreshScores}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Refresh
            </button>
          ) : null
        ) : !confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetScores();
                setConfirmReset(false);
              }}
              className="rounded px-2 py-1 text-xs font-semibold text-red-300 bg-red-500/20 hover:bg-red-500/30 transition-colors whitespace-nowrap shrink-0"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded px-2 py-1 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {visibleScores.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          No recorded missions yet. Launch a ball to claim the top rank.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/60 text-xs font-medium text-slate-400">
                <th className="py-2 pr-2 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Pilot</th>
                <th className="py-2 pr-3 font-medium">Rank</th>
                <th className="py-2 text-right font-medium">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40 text-sm">
              {visibleScores.map((entry, idx) => {
                const isHighlighted = entry.id === highlightedId;
                return (
                  <tr
                    key={entry.id}
                    className={
                      isHighlighted
                        ? 'bg-amber-500/10 text-amber-200'
                        : 'text-slate-300'
                    }
                  >
                    <td className="py-2 pr-2 font-mono tabular-nums text-xs text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2 pr-3 font-mono font-bold tracking-wider text-slate-100">
                      {entry.initials}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-400 whitespace-nowrap">
                      {entry.rank}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-amber-400">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(hasMoreScores || syncNotice) && (
        <div className="mt-2.5 flex items-center justify-between gap-3 text-[11px] text-slate-400">
          <span>{syncNotice ?? ''}</span>
          {hasMoreScores && onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="font-semibold text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              View Top {scores.length}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
