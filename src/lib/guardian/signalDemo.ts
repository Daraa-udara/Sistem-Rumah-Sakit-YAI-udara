import { GuardianSignalEngine } from "./signalMachine";
import type {
  GuardianSeatSignalSnapshot,
  GuardianTransitionEntry,
} from "./signalTypes";

export interface SignalDemoStage {
  id: string;
  label: string;
  targetSec: number;
  description: string;
}

/**
 * Isolated deterministic "Try signal loss" demonstration running through the REAL
 * GuardianSignalEngine reducer. Never mutates live bindings, ward status, KPIs,
 * alerts, audio, or WatchGuard Rewind.
 */
export const SIGNAL_DEMO_STAGES: SignalDemoStage[] = [
  {
    id: "tracking",
    label: "1. Tracking",
    targetSec: 3.5,
    description: "Seat A4 live webcam updating with fresh face, shoulders, and normal lighting.",
  },
  {
    id: "face_missing",
    label: "2. Face lost (Limited)",
    targetSec: 8.5,
    description: "Video keeps advancing and shoulders remain tracked, while face landmarks vanish for 4 s.",
  },
  {
    id: "both_missing",
    label: "3. Both lost",
    targetSec: 13.5,
    description: "Video keeps updating, while both face and shoulders are absent for > 3 s.",
  },
  {
    id: "stalled",
    label: "4. Frames stalled",
    targetSec: 17.5,
    description: "Stream stays connected, but video frames stop advancing for > 2 s.",
  },
  {
    id: "low_light",
    label: "5. Low light + delay",
    targetSec: 21.5,
    description: "Frames resume under low ambient lighting (< 30%) while pose analysis lags.",
  },
  {
    id: "recovered",
    label: "6. Restored",
    targetSec: 27.5,
    description: "Fresh face, shoulders, and normal light sustain 2 s continuous recovery -> Tracking.",
  },
];

export const SIGNAL_DEMO_DURATION_SEC = 28;

const BASE_WALL_MS = 1766920000000;

/**
 * Deterministically evaluates the synthetic signal-loss walkthrough up to `elapsedSec`
 * using a fresh isolated `GuardianSignalEngine` instance.
 */
export function evaluateSignalDemoAt(elapsedSec: number): {
  elapsedSec: number;
  activeStageId: string;
  seats: Record<string, GuardianSeatSignalSnapshot>;
  transitions: GuardianTransitionEntry[];
} {
  const clampedSec = Math.max(0, Math.min(SIGNAL_DEMO_DURATION_SEC, elapsedSec));
  const targetMs = Math.round(clampedSec * 1000);
  const engine = new GuardianSignalEngine({}, 0);
  const gen = engine.bindSource({
    seatId: "A4",
    sourceKind: "webcam",
    lifecycle: "starting",
    nowMs: 0,
    wallMs: BASE_WALL_MS,
  });

  // Step deterministically at 200ms cadence (5 Hz) through the real reducer
  const stepMs = 200;
  for (let t = 200; t <= targetMs; t += stepMs) {
    const wall = BASE_WALL_MS + t;
    const sec = t / 1000;

    if (sec <= 4.0) {
      // Stage 1: Full healthy tracking
      engine.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, viaRvfc: true });
      engine.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, found: true });
      engine.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, shouldersFound: true });
      if (t % 400 === 0) {
        engine.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, luminancePct: 72, isFreshSample: true });
      }
    } else if (sec <= 9.0) {
      // Stage 2: Face landmarks disappear while video + shoulders continue
      engine.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, viaRvfc: true });
      engine.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, found: false });
      engine.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, shouldersFound: true });
      if (t % 400 === 0) {
        engine.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, luminancePct: 70, isFreshSample: true });
      }
    } else if (sec <= 14.0) {
      // Stage 3: Both face & shoulders absent while video still updates
      engine.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, viaRvfc: true });
      engine.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, found: false });
      engine.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, shouldersFound: false });
      if (t % 400 === 0) {
        engine.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, luminancePct: 68, isFreshSample: true });
      }
    } else if (sec <= 18.0) {
      // Stage 4: Video frames stall (watchdog ticks with no advancing video frames)
      engine.tickWatchdog(t, wall);
    } else if (sec <= 22.0) {
      // Stage 5: Frames resume under low light (<30%) while pose analysis delays
      engine.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, viaRvfc: true });
      engine.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, found: true });
      if (t % 400 === 0) {
        engine.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, luminancePct: 18, isFreshSample: true });
      }
      engine.tickWatchdog(t, wall);
    } else {
      // Stage 6: Full fresh tracking + normal light -> Recovering (2s) -> Tracking
      engine.onVideoFrame({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, viaRvfc: true });
      engine.onFaceResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, found: true });
      engine.onPoseResult({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, ran: true, shouldersFound: true });
      if (t % 400 === 0) {
        engine.onLuminanceSample({ seatId: "A4", generationId: gen, nowMs: t, wallMs: wall, luminancePct: 74, isFreshSample: true });
      }
    }
  }

  engine.tickWatchdog(targetMs, BASE_WALL_MS + targetMs);

  let activeStageId = SIGNAL_DEMO_STAGES[0].id;
  if (clampedSec > 22.0) activeStageId = "recovered";
  else if (clampedSec > 18.0) activeStageId = "low_light";
  else if (clampedSec > 14.0) activeStageId = "stalled";
  else if (clampedSec > 9.0) activeStageId = "both_missing";
  else if (clampedSec > 4.0) activeStageId = "face_missing";

  return {
    elapsedSec: clampedSec,
    activeStageId,
    seats: engine.getSeatSnapshots(targetMs, BASE_WALL_MS + targetMs),
    transitions: engine.getTransitions(),
  };
}
