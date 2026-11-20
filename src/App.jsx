import React from 'react';
import {
  Camera,
  Clock,
  LogOut,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import useWaitingRoomStore from './store/useWaitingRoomStore';
import thresholds from './config/thresholds.json';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MagneticButton from './components/ui/MagneticButton';
import TiltBentoCard from './components/ui/TiltBentoCard';

function CommandShellWorkspace() {
  const {
    currentView,
    session,
    timeWarpMode,
    selectedSeatId,
    seats,
    setSelectedSeatId,
    setCurrentView,
    toggleTimeWarpMode,
    updateSeatMetrics,
    resetSeatsToDefault,
    logout,
  } = useWaitingRoomStore();

  const activeSeatId = session?.activeSeatId || selectedSeatId || 'A4';
  const activeSeat = seats[selectedSeatId] || seats[activeSeatId] || seats.A4;

  return (
    <div className="min-h-screen bg-medical-grid text-slate-100">
      {/* Temporary High-Tech Command Shell Header (Ready for Phase 3 Dashboard Injection) */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#060A12]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          {/* Left: Logged-in Role & Operator Identity */}
          <div className="flex items-center gap-3.5">
            {session?.photoURL ? (
              <img
                src={session.photoURL}
                alt={session.user}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-xl border border-cyan-400/60 object-cover glow-cyan"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/40 glow-cyan">
                {currentView === 'FRONTDESK' ? (
                  <Monitor className="h-5 w-5 text-cyan-400" />
                ) : (
                  <Camera className="h-5 w-5 text-emerald-400" />
                )}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-lg font-bold text-white">
                  Waiting Guard{' '}
                  <span className="text-cyan-400">
                    {currentView === 'FRONTDESK'
                      ? 'Frontdesk Command Center'
                      : 'Smart CCTV Camera Node'}
                  </span>
                </span>
                <span className="rounded-md bg-cyan-500/15 border border-cyan-400/40 px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase text-cyan-300">
                  ROLE: {session?.role || currentView}
                </span>
                {session?.authProvider === 'GOOGLE_FIREBASE' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 border border-cyan-400/50 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-cyan-200">
                    GOOGLE VERIFIED
                  </span>
                )}
                {session?.isJudgeBypass && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-emerald-300">
                    <Sparkles className="h-3 w-3" /> JUDGE EXPRESS PASS
                  </span>
                )}
              </div>
              <p className="font-mono-tech text-xs text-slate-400">
                Operator:{' '}
                <span className="text-slate-200">
                  {session?.user || 'Clinical Officer'}
                  {session?.email ? ` (${session.email})` : ''}
                </span>{' '}
                • Bound Seat Node: <span className="text-cyan-300 font-bold">{activeSeatId}</span>
              </p>
            </div>
          </div>

          {/* Right: Active Time-Warp Badge, Selected Seat Node, Role Switcher & Log Out */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTimeWarpMode}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 font-mono-tech text-xs text-slate-200 hover:border-cyan-500/50 transition cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              <span>TIME-WARP:</span>
              <span
                className={
                  timeWarpMode === 'JUDGE_5S'
                    ? 'font-bold text-amber-300'
                    : 'font-bold text-emerald-300'
                }
              >
                {timeWarpMode === 'JUDGE_5S' ? 'JUDGE_5S (5s)' : 'REAL_5M (300s)'}
              </span>
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 font-mono-tech text-xs text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>SEAT NODE: {selectedSeatId}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                setCurrentView(currentView === 'FRONTDESK' ? 'CAMERA_NODE' : 'FRONTDESK')
              }
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 font-mono-tech text-xs text-cyan-300 hover:bg-cyan-500/20 transition cursor-pointer"
            >
              {currentView === 'FRONTDESK' ? (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  <span>Switch to Camera Node</span>
                </>
              ) : (
                <>
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Switch to Frontdesk</span>
                </>
              )}
            </button>

            <MagneticButton variant="secondary" onClick={logout}>
              <LogOut className="h-4 w-4 text-rose-400" />
              <span>Log Out / Return to Landing</span>
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* Command Shell Body — Live Zustand Store Inspector (Phase 3 Injection Target) */}
      <main className="mx-auto max-w-7xl px-6 py-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <TiltBentoCard glowColor="cyan" disableTilt className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <span className="font-mono-tech text-[11px] uppercase tracking-wider text-cyan-400">
                  Phase 2 Command Shell • Zustand Global Store Active
                </span>
                <h2 className="font-display text-lg font-bold text-white">
                  Waiting Room Seat Nodes ({Object.keys(seats).length} Bays)
                </h2>
              </div>
              <button
                type="button"
                onClick={resetSeatsToDefault}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono-tech text-xs text-slate-300 hover:border-cyan-500/40 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reset Baseline</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {Object.values(seats).map((seat) => {
                const isSelected = seat.id === selectedSeatId;
                const statusColor =
                  seat.alertLevel === 'RED'
                    ? 'border-rose-500/80 bg-rose-950/30 animate-code-blue'
                    : seat.alertLevel === 'YELLOW'
                    ? 'border-amber-500/70 bg-amber-950/25 glow-amber'
                    : seat.alertLevel === 'GREEN'
                    ? 'border-emerald-500/60 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-900/40';

                return (
                  <div
                    key={seat.id}
                    onClick={() => setSelectedSeatId(seat.id)}
                    className={`rounded-2xl border p-4 transition cursor-pointer ${statusColor} ${
                      isSelected ? 'ring-2 ring-cyan-400' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-bold text-white">
                          Seat {seat.id}
                        </span>
                        <span className="rounded bg-black/40 px-2 py-0.5 font-mono-tech text-[10px] text-slate-300">
                          {seat.patientCode}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase ${
                          seat.alertLevel === 'RED'
                            ? 'bg-rose-500/30 text-rose-200'
                            : seat.alertLevel === 'YELLOW'
                            ? 'bg-amber-500/30 text-amber-200'
                            : seat.alertLevel === 'GREEN'
                            ? 'bg-emerald-500/30 text-emerald-200'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {seat.status}
                      </span>
                    </div>

                    <div className="mt-1 text-xs text-slate-400">{seat.zone}</div>

                    <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-950/70 p-2.5 font-mono-tech text-[11px]">
                      <div>
                        <span className="block text-[9px] text-slate-500">EAR</span>
                        <span className="font-semibold text-cyan-300">
                          {seat.metrics.ear.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">TILT</span>
                        <span className="font-semibold text-rose-300">
                          {seat.metrics.headTiltDeg.toFixed(1)}&deg;
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">PAIN</span>
                        <span className="font-semibold text-amber-300">
                          {seat.metrics.grimaceScore.toFixed(2)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-500">CLOSED</span>
                        <span className="font-semibold text-slate-200">
                          {seat.metrics.eyesClosedSec}s
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </TiltBentoCard>
        </div>

        {/* Right 5 Cols: Live Seat Biometric Simulator */}
        <div className="lg:col-span-5 space-y-6">
          <TiltBentoCard
            glowColor={
              activeSeat.alertLevel === 'RED'
                ? 'rose'
                : activeSeat.alertLevel === 'YELLOW'
                ? 'amber'
                : 'emerald'
            }
            disableTilt
            className="p-6"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="font-mono-tech text-xs uppercase tracking-wider text-cyan-400">
                  Live Store Telemetry Controller
                </span>
                <h3 className="font-display text-xl font-bold text-white">
                  Bay {activeSeat.id} • {activeSeat.patientCode}
                </h3>
              </div>
              <span className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 font-mono-tech text-xs font-bold text-white">
                {activeSeat.alertLevel}
              </span>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="flex justify-between font-mono-tech text-xs">
                  <span className="text-slate-300">Eye Aspect Ratio (EAR)</span>
                  <span className="text-cyan-300">
                    {activeSeat.metrics.ear.toFixed(2)} (thr: {thresholds.earThreshold})
                  </span>
                </div>
                <input
                  type="range"
                  min="0.04"
                  max="0.40"
                  step="0.01"
                  value={activeSeat.metrics.ear}
                  onChange={(e) =>
                    updateSeatMetrics(activeSeat.id, {
                      metrics: { ear: parseFloat(e.target.value) },
                    })
                  }
                  className="hud-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-tech text-xs">
                  <span className="text-slate-300">Head Slump Angle (&deg;)</span>
                  <span className="text-rose-300">
                    {activeSeat.metrics.headTiltDeg.toFixed(1)}&deg; (crit:{' '}
                    {thresholds.headTiltCriticalDeg}&deg;)
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="60"
                  step="1"
                  value={activeSeat.metrics.headTiltDeg}
                  onChange={(e) =>
                    updateSeatMetrics(activeSeat.id, {
                      metrics: { headTiltDeg: parseFloat(e.target.value) },
                    })
                  }
                  className="hud-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between font-mono-tech text-xs">
                  <span className="text-slate-300">Closed Duration (sec)</span>
                  <span className="text-emerald-300">{activeSeat.metrics.eyesClosedSec}s</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="1"
                  value={activeSeat.metrics.eyesClosedSec}
                  onChange={(e) =>
                    updateSeatMetrics(activeSeat.id, {
                      metrics: { eyesClosedSec: parseInt(e.target.value, 10) },
                    })
                  }
                  className="hud-slider mt-1.5 w-full"
                />
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
              <div className="font-mono-tech text-[10px] uppercase tracking-wider text-slate-400">
                AI Clinical Triage Synthesis
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-200">
                {activeSeat.aiTriageNote}
              </p>
            </div>
          </TiltBentoCard>
        </div>
      </main>
    </div>
  );
}

export function App() {
  const currentView = useWaitingRoomStore((state) => state.currentView);

  if (currentView === 'LOGIN') {
    return <LoginPage />;
  }

  if (currentView === 'FRONTDESK' || currentView === 'CAMERA_NODE') {
    return <CommandShellWorkspace />;
  }

  return <LandingPage />;
}

export default App;
