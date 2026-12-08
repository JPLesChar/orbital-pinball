import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, Play } from 'lucide-react';
import { subscribeAnonymousAuth } from './firebase';
import { PinballEngine } from './game/physics';
import { soundManager } from './game/sound';
import {
  clearHighScores,
  fetchGlobalHighScores,
  getRankForScore,
  loadHighScores,
  qualifiesForLeaderboard,
  saveHighScore,
  submitGlobalHighScore,
  subscribeGlobalHighScores,
} from './game/storage';
import { HighScoreEntry, TableHUDState } from './game/types';
import { PinballCanvas } from './components/PinballCanvas';
import { ScoreboardPanel } from './components/ScoreboardPanel';
import { HighScoreTable } from './components/HighScoreTable';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveTab = 'play' | 'scores' | 'rules';

export default function App() {
  const engineRef = useRef<PinballEngine>(new PinballEngine());
  const [hud, setHud] = useState<TableHUDState>(() => engineRef.current.getHUDState());
  const [highScores, setHighScores] = useState<HighScoreEntry[]>(() => loadHighScores());
  const highScoresRef = useRef<HighScoreEntry[]>(highScores);
  const [authReady, setAuthReady] = useState(false);
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [highlightedScoreId, setHighlightedScoreId] = useState<string | null>(null);
  const [hasSavedScore, setHasSavedScore] = useState(false);
  const [lastSaveSynced, setLastSaveSynced] = useState(false);
  const [qualifies, setQualifies] = useState(false);
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');

  useEffect(() => {
    highScoresRef.current = highScores;
  }, [highScores]);

  // Initialize invisible Firebase Anonymous Auth session
  useEffect(() => {
    const unsubscribe = subscribeAnonymousAuth(({ user, errorCode }) => {
      setAuthUid(user?.uid ?? null);
      setAuthErrorCode(errorCode);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Subscribe to global Top 10 leaderboard only after Anonymous Auth is ready & authenticated
  useEffect(() => {
    if (!authReady || !authUid) return;
    const unsubscribe = subscribeGlobalHighScores(
      authUid,
      (globalScores) => {
        setHighScores(globalScores);
      },
      () => {
        // Keep local fallback scores visible if offline or rules deny
      }
    );
    return unsubscribe;
  }, [authReady, authUid]);

  // Wire game over callback against the current active leaderboard (global or local fallback)
  useEffect(() => {
    engineRef.current.setOnGameOver((finalScore) => {
      const currentScores = authUid ? highScoresRef.current : loadHighScores();
      setHighScores(currentScores);
      setQualifies(qualifiesForLeaderboard(finalScore, currentScores));
      setHasSavedScore(false);
    });
  }, [authUid]);

  // Fixed-rate simulation & HUD sync loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      engineRef.current.step(dt);

      hudAccumulator += dt;
      if (hudAccumulator >= 1 / 30) {
        hudAccumulator = 0;
        setHud(engineRef.current.getHUDState());
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleStartGame = useCallback(() => {
    soundManager.unlock();
    setHasSavedScore(false);
    setLastSaveSynced(false);
    setQualifies(false);
    setHighlightedScoreId(null);
    setActiveTab('play');
    engineRef.current.startNewGame();
    setHud(engineRef.current.getHUDState());
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current.togglePause();
    setHud(engineRef.current.getHUDState());
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundManager.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleSaveScore = useCallback(
    async (initials: string) => {
      if (hasSavedScore) return;
      const finalScore = engineRef.current.score;
      const missionsCompleted = engineRef.current.mission.completedCount;
      const rank = getRankForScore(finalScore, missionsCompleted);

      // Save locally first for offline resilience & last-used initials persistence
      const { scores, savedEntry } = saveHighScore({
        initials,
        score: finalScore,
        rank,
        missionsCompleted,
      });
      setHasSavedScore(true);
      setLastSaveSynced(false);

      if (authUid) {
        try {
          const remoteId = await submitGlobalHighScore(authUid, {
            initials,
            score: finalScore,
            rank,
            missionsCompleted,
          });
          setLastSaveSynced(true);
          setHighlightedScoreId(remoteId);
          return;
        } catch {
          // Fallback to local score display if offline or request rejected
          setLastSaveSynced(false);
        }
      }

      setHighScores(scores);
      setHighlightedScoreId(savedEntry.id);
    },
    [authUid, hasSavedScore]
  );

  const handleRefreshScores = useCallback(async () => {
    if (!authUid) {
      setHighScores(loadHighScores());
      return;
    }
    try {
      const latest = await fetchGlobalHighScores(authUid);
      setHighScores(latest);
    } catch {
      // Retain currently displayed scores if offline
    }
  }, [authUid]);

  const handleResetScores = useCallback(() => {
    const reset = clearHighScores();
    setHighScores(reset);
    setHighlightedScoreId(null);
  }, []);

  const handleFlipperDown = useCallback((side: 'left' | 'right') => {
    soundManager.unlock();
    engineRef.current.setFlipperPressed(side, true);
  }, []);

  const handleFlipperUp = useCallback((side: 'left' | 'right') => {
    engineRef.current.setFlipperPressed(side, false);
  }, []);

  const handlePlungerStart = useCallback(() => {
    soundManager.unlock();
    engineRef.current.startPlunger();
  }, []);

  const handlePlungerRelease = useCallback(() => {
    engineRef.current.releasePlunger();
  }, []);

  const handleNudge = useCallback((dir: 'left' | 'right' | 'up') => {
    engineRef.current.nudgeTable(dir);
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Allow typing initials when Game Over input is focused
      if (
        document.activeElement &&
        (document.activeElement.tagName === 'INPUT' ||
          document.activeElement.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (e.code === 'ArrowLeft' || e.code === 'KeyZ' || e.code === 'KeyA' || e.code === 'ShiftLeft') {
        e.preventDefault();
        soundManager.unlock();
        if (!e.repeat) engineRef.current.setFlipperPressed('left', true);
      } else if (
        e.code === 'ArrowRight' ||
        e.code === 'Slash' ||
        e.code === 'KeyD' ||
        e.code === 'ShiftRight'
      ) {
        e.preventDefault();
        soundManager.unlock();
        if (!e.repeat) engineRef.current.setFlipperPressed('right', true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        soundManager.unlock();
        if (!e.repeat) engineRef.current.startPlunger();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyX' || e.code === 'KeyN') {
        e.preventDefault();
        soundManager.unlock();
        if (!e.repeat) engineRef.current.nudgeTable('up');
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) handleTogglePause();
      } else if (e.code === 'KeyM') {
        if (!e.repeat) handleToggleMute();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyZ' || e.code === 'KeyA' || e.code === 'ShiftLeft') {
        engineRef.current.setFlipperPressed('left', false);
      } else if (
        e.code === 'ArrowRight' ||
        e.code === 'Slash' ||
        e.code === 'KeyD' ||
        e.code === 'ShiftRight'
      ) {
        engineRef.current.setFlipperPressed('right', false);
      } else if (e.code === 'Space') {
        engineRef.current.releasePlunger();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleToggleMute, handleTogglePause]);

  const isAnonymousAuthBlocked =
    authErrorCode === 'auth/operation-not-allowed' ||
    authErrorCode === 'auth/admin-restricted-operation';

  const compactSyncNotice = authUid
    ? null
    : isAnonymousAuthBlocked
      ? 'Local save only — enable Anonymous Sign-In in Firebase Console for global sync.'
      : authReady
        ? 'Local arcade mode on this device.'
        : null;

  const saveConfirmationText = lastSaveSynced
    ? 'Score synced to the Global Hall of Fame.'
    : isAnonymousAuthBlocked
      ? 'Saved locally on this device (enable Anonymous Sign-In in Firebase Console for global sync).'
      : 'Score saved locally on this device.';

  return (
    <div className="min-h-dvh bg-[#090D16] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-slate-800/80 bg-[#0B101B]/95">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 sm:gap-8 px-3 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-lg sm:text-xl font-bold tracking-wide text-slate-100 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            Orbital Vanguard
          </button>

          {/* Zone 2: Concise Navigation Links */}
          <nav className="flex items-center gap-4 sm:gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('play')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'play'
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Playfield
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scores')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'scores'
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              High Scores
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'rules'
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Rules
            </button>
          </nav>

          {/* Zone 3: Primary Actions & Sound Toggle */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              aria-pressed={muted}
              title={muted ? 'Unmute Sound (M)' : 'Mute Sound (M)'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                muted
                  ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                  : 'border-slate-700 bg-[#141B29] text-slate-200 hover:border-amber-500/60 hover:text-amber-300'
              }`}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{muted ? 'Muted' : 'Audio'}</span>
            </button>
            <button
              type="button"
              onClick={handleStartGame}
              className="rounded-lg bg-amber-500 px-3 sm:px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-3 py-3 sm:px-6 sm:py-5">
        {activeTab === 'play' && (
          <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-6">
            {/* Mobile Compact DMD Strip */}
            <div className="flex w-full max-w-[440px] items-center justify-between rounded-lg border border-slate-800 bg-[#111827] px-3.5 py-2 lg:hidden">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xl font-bold text-amber-400 tabular-nums">
                  {hud.score.toLocaleString()}
                </span>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  Ball {hud.ballNumber}/{hud.maxBalls}
                </span>
                <span className="text-xs text-amber-300 font-mono tabular-nums">
                  {hud.multiplier}X
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    aria-label={hud.gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
                    className="rounded-md p-2 text-slate-300 hover:bg-slate-800"
                  >
                    {hud.gameState === 'PAUSED' ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <Pause className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                  className="rounded-md p-2 text-slate-300 hover:bg-slate-800"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Dominant Anchor: Playfield Cabinet */}
            <div className="flex items-center justify-center">
              <PinballCanvas
                engineRef={engineRef}
                hud={hud}
                qualifiesForHighScore={qualifies}
                hasSavedScore={hasSavedScore}
                saveConfirmationText={saveConfirmationText}
                onStartGame={handleStartGame}
                onResumeGame={handleTogglePause}
                onSaveScore={handleSaveScore}
                onFlipperDown={handleFlipperDown}
                onFlipperUp={handleFlipperUp}
                onPlungerStart={handlePlungerStart}
                onPlungerRelease={handlePlungerRelease}
              />
            </div>

            {/* Mobile Ergonomic Touch Controls */}
            <div className="grid w-full max-w-[440px] grid-cols-4 gap-2 lg:hidden">
              <button
                type="button"
                onPointerDown={() => handleFlipperDown('left')}
                onPointerUp={() => handleFlipperUp('left')}
                onPointerLeave={() => handleFlipperUp('left')}
                onPointerCancel={() => handleFlipperUp('left')}
                className="min-h-[48px] rounded-xl border border-slate-700 bg-[#141B29] text-xs font-bold text-slate-100 active:bg-amber-500 active:text-slate-950 select-none touch-none"
              >
                L Flip
              </button>
              <button
                type="button"
                onClick={() => handleNudge('up')}
                className="min-h-[48px] rounded-xl border border-slate-700 bg-[#141B29] text-xs font-semibold text-slate-300 active:bg-amber-500 active:text-slate-950 select-none"
              >
                Nudge
              </button>
              <button
                type="button"
                onPointerDown={handlePlungerStart}
                onPointerUp={handlePlungerRelease}
                onPointerLeave={handlePlungerRelease}
                onPointerCancel={handlePlungerRelease}
                disabled={!hud.ballInShooter}
                className={`min-h-[48px] rounded-xl border text-xs font-bold select-none touch-none ${
                  hud.ballInShooter
                    ? 'border-amber-500/70 bg-amber-500/20 text-amber-300 active:bg-amber-500 active:text-slate-950'
                    : 'border-slate-800 bg-slate-900/50 text-slate-600'
                }`}
              >
                Launch
              </button>
              <button
                type="button"
                onPointerDown={() => handleFlipperDown('right')}
                onPointerUp={() => handleFlipperUp('right')}
                onPointerLeave={() => handleFlipperUp('right')}
                onPointerCancel={() => handleFlipperUp('right')}
                className="min-h-[48px] rounded-xl border border-slate-700 bg-[#141B29] text-xs font-bold text-slate-100 active:bg-amber-500 active:text-slate-950 select-none touch-none"
              >
                R Flip
              </button>
            </div>

            {/* Desktop Telemetry & Leaderboard Console */}
            <div className="hidden lg:flex w-[390px] xl:w-[420px] flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-medium text-slate-400">
                  Backglass Telemetry
                </span>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-amber-300 transition-colors"
                >
                  {muted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      Sound Off (M)
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Sound On (M)
                    </>
                  )}
                </button>
              </div>
              <ScoreboardPanel
                hud={hud}
                highScores={highScores}
                highlightedScoreId={highlightedScoreId}
                isGlobalSync={Boolean(authUid)}
                syncNotice={compactSyncNotice}
                onViewAllScores={() => setActiveTab('scores')}
                onResetScores={handleResetScores}
                onRefreshScores={handleRefreshScores}
                onFlipperDown={handleFlipperDown}
                onFlipperUp={handleFlipperUp}
                onPlungerStart={handlePlungerStart}
                onPlungerRelease={handlePlungerRelease}
                onNudge={handleNudge}
                onTogglePause={handleTogglePause}
              />
            </div>
          </div>
        )}

        {activeTab === 'scores' && (
          <div className="mx-auto w-full max-w-2xl rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-4">
              <p className="text-xs text-slate-400">
                {authUid
                  ? 'Global Top 10 leaderboard synced across all players and devices.'
                  : authErrorCode === 'auth/operation-not-allowed' ||
                      authErrorCode === 'auth/admin-restricted-operation'
                    ? 'Global sync pending Anonymous Sign-In setup in Firebase Console — saving locally for now.'
                    : 'Offline arcade mode — scores saved locally on this device.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('play')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 shrink-0"
              >
                Back to Playfield
              </button>
            </div>
            <HighScoreTable
              scores={highScores}
              highlightedId={highlightedScoreId}
              isGlobalSync={Boolean(authUid)}
              onResetScores={handleResetScores}
              onRefreshScores={handleRefreshScores}
            />
          </div>
        )}

        {activeTab === 'rules' && (
          <div className="mx-auto w-full max-w-2xl rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
                Flight Manual &amp; Scoring Guide
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('play')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300"
              >
                Back to Playfield
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 text-sm">
              <div className="space-y-2">
                <h3 className="font-display text-lg font-semibold text-amber-400">
                  Table Features
                </h3>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  <li>
                    <strong className="text-slate-100">Skill Shot &amp; O-R-B Lanes:</strong> Select the pulsing gold lane with flippers before launch and hit it within 4.5s for +15,000. Lighting all 3 lanes raises your Bonus Multiplier up to 10X.
                  </li>
                  <li>
                    <strong className="text-slate-100">Weapon Overdrive (LSR / PLS):</strong> Light both mid-table star rollovers to trigger 12 seconds of 2X Overdrive scoring across the entire playfield.
                  </li>
                  <li>
                    <strong className="text-slate-100">3-Bank Drop &amp; Shield Banks:</strong> Clear the left red drop targets to relight Kickback; hit all 3 right shield targets to raise the 18s Center Drain Post.
                  </li>
                  <li>
                    <strong className="text-slate-100">Fuel Cells &amp; Combo Chains:</strong> Hit targets, orbits, and the upper-right Fuel Cell to keep Reactor Fuel charged for a 1.25X score boost, and chain shots within 5.5s for escalating Combo bonuses.
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-lg font-semibold text-amber-400">
                  Controls &amp; Missions
                </h3>
                <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                  <li>
                    <strong className="text-slate-100">Flippers:</strong> Z, A, or Left Arrow for left; /, D, or Right Arrow for both right flippers (including upper mini-flipper).
                  </li>
                  <li>
                    <strong className="text-slate-100">Plunger:</strong> Hold Space (or Launch button) to compress the spring and release to fire.
                  </li>
                  <li>
                    <strong className="text-slate-100">Table Nudge:</strong> Press X, N, or Up Arrow to bump the ball. Three rapid nudges trigger TILT and shut down table lighting for the ball.
                  </li>
                  <li>
                    <strong className="text-slate-100">Multiball &amp; Extra Ball:</strong> Odd-numbered missions unleash 3-ball Multiball; even-numbered missions award an Extra Ball.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
}
