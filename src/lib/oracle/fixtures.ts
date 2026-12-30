import { ORACLE_CONFIG } from "./config";
import { OracleSessionEngine } from "./engine";
import type { OracleRangeMinutes, OracleSeatSnapshot } from "./types";

/**
 * Fixed local wall clock origin for deterministic synthetic story display: 14:20:00 -> 14:30:00.
 * Using local year/month/day/14:20 ensures `formatTimeHM` always renders 14:20..14:30.
 */
export const ORACLE_EXAMPLE_START_WALL_MS = new Date(2026, 11, 28, 14, 20, 0, 0).getTime();
export const ORACLE_EXAMPLE_DURATION_SEC = 600; // 10 minutes (14:20 -> 14:30)
export const ORACLE_EXAMPLE_PLAYBACK_RATE_SIM_SEC_PER_REAL_SEC = 20; // 600s in 30 real seconds

export interface OracleStoryChapter {
  id: string;
  label: string;
  secOffset: number;
  timeLabel: string;
  description: string;
}

export const A3_STORY_CHAPTERS: readonly OracleStoryChapter[] = [
  {
    id: "ref",
    label: "1. First-minute reference",
    secOffset: 60,
    timeLabel: "14:21",
    description: "First 60 s establishes the fixed session reference (facial 12 pts, roll 4°, eyes closed 1.0 s).",
  },
  {
    id: "climb",
    label: "2. Facial index climbs",
    secOffset: 300,
    timeLabel: "14:25",
    description: "At 14:24 the facial expression signal begins rising above the 12-point reference.",
  },
  {
    id: "gestures",
    label: "3. Three chest gestures",
    secOffset: 480,
    timeLabel: "14:28",
    description: "At 14:27 three separate 1-second hand-to-chest gesture flags occur (14:27:10, 14:27:30, 14:27:50).",
  },
  {
    id: "roll",
    label: "4. Head roll rises",
    secOffset: 600,
    timeLabel: "14:30",
    description: "At 14:29 head roll rises to 16° and final summary reaches +24 pts, +12°, +3.0 s, 3 gestures.",
  },
] as const;

const A3_MINUTE_FACIAL = [12, 12, 12, 12, 18, 23, 28, 32, 34, 36] as const;
const A3_MINUTE_ROLL = [4, 4, 4, 4, 5, 5, 6, 7, 9, 16] as const;
const A3_MINUTE_CLOSED_SEC = [1, 1, 1, 1, 1, 2, 2, 2, 3, 4] as const;
const A3_GESTURE_SECONDS_IN_MIN_7 = new Set([10, 30, 50]);

/** Tracking gap window for A3: [14:29:20, 14:29:50) -> relative seconds [560, 590). */
export const A3_GAP_START_SEC = 560;
export const A3_GAP_END_SEC = 590;

/**
 * Builds the deterministic A3 ten-minute synthetic engine through the exact same
 * `OracleSessionEngine` aggregation, episode, comparison, and explanation pipeline.
 */
export function buildA3SyntheticEngine(opts?: { simulateGap?: boolean }): OracleSessionEngine {
  const simulateGap = Boolean(opts?.simulateGap);
  const engine = new OracleSessionEngine({
    sessionKey: simulateGap ? "synthetic-example:A3:gap" : "synthetic-example:A3:full",
    seatId: "A3",
    generationId: simulateGap ? 9002 : 9001,
    sourceKind: "synthetic_example",
    sessionStartMs: 0,
    sessionStartWallMs: ORACLE_EXAMPLE_START_WALL_MS,
    lifecycle: "active",
    cfg: ORACLE_CONFIG,
  });

  let frameId = 1;
  for (let min = 0; min < 10; min++) {
    const baseFacial = A3_MINUTE_FACIAL[min];
    const baseRoll = A3_MINUTE_ROLL[min];
    const closedTotal = A3_MINUTE_CLOSED_SEC[min];

    for (let secInMin = 0; secInMin < 60; secInMin++) {
      const absSec = min * 60 + secInMin;
      // Simulate a tracking gap: omit all observations in [14:29:20, 14:29:50) -> [560, 590)
      if (simulateGap && absSec >= A3_GAP_START_SEC && absSec < A3_GAP_END_SEC) {
        continue;
      }

      const isGestureSec = min === 7 && A3_GESTURE_SECONDS_IN_MIN_7.has(secInMin);
      const facialValue = isGestureSec ? 48 : baseFacial;

      // Eye closures:
      // - For 1..3s total: one closure starting at second 5 (`[5, 5 + closedTotal)`)
      // - For 4s in final minute (min 9): two separate 2s closures at `[5, 7)` and `[55, 57)`
      const isClosedSec =
        min === 9
          ? (secInMin >= 5 && secInMin < 7) || (secInMin >= 55 && secInMin < 57)
          : secInMin >= 5 && secInMin < 5 + closedTotal;

      for (let q = 0; q < 4; q++) {
        const timeMs = absSec * 1000 + q * 250;
        const wallMs = ORACLE_EXAMPLE_START_WALL_MS + timeMs;
        engine.ingestObservation({
          seatId: "A3",
          generationId: simulateGap ? 9002 : 9001,
          timeMs,
          wallMs,
          frameId: frameId++,
          faceRan: true,
          faceDetected: true,
          hasFaceBlendshapes: true,
          facialIndex: facialValue,
          hasValidEyeLandmarks: true,
          headRollDeg: baseRoll,
          isEyesClosed: isClosedSec,
          isPhoneLookdownGuard: false,
          poseRan: true,
          poseDetected: true,
          severeBodySlump: false,
          gestureDetected: isGestureSec,
          gestureZones: isGestureSec ? ["CHEST"] : [],
          luminanceFresh: true,
          luminancePct: 72,
        });
      }
    }
  }

  engine.flushUpTo(ORACLE_EXAMPLE_DURATION_SEC * 1000, ORACLE_EXAMPLE_START_WALL_MS + ORACLE_EXAMPLE_DURATION_SEC * 1000);
  return engine;
}

/**
 * Builds the deterministic B1 ten-minute comparison story through the exact same
 * `OracleSessionEngine`: constant facial 9, roll 5°, 1s closed/min, zero gestures,
 * and two explicit 15-second phone-guard active periods at 14:24 and 14:27.
 */
export function buildB1SyntheticEngine(): OracleSessionEngine {
  const engine = new OracleSessionEngine({
    sessionKey: "synthetic-example:B1:full",
    seatId: "B1",
    generationId: 9010,
    sourceKind: "synthetic_example",
    sessionStartMs: 0,
    sessionStartWallMs: ORACLE_EXAMPLE_START_WALL_MS,
    lifecycle: "active",
    cfg: ORACLE_CONFIG,
  });

  let frameId = 1;
  for (let min = 0; min < 10; min++) {
    for (let secInMin = 0; secInMin < 60; secInMin++) {
      const absSec = min * 60 + secInMin;
      const isClosedSec = secInMin === 5;
      // Two explicit phone-use guard periods: 14:24:00..14:24:15 and 14:27:00..14:27:15
      const isPhoneGuardSec = (min === 4 || min === 7) && secInMin < 15;

      for (let q = 0; q < 4; q++) {
        const timeMs = absSec * 1000 + q * 250;
        const wallMs = ORACLE_EXAMPLE_START_WALL_MS + timeMs;
        engine.ingestObservation({
          seatId: "B1",
          generationId: 9010,
          timeMs,
          wallMs,
          frameId: frameId++,
          faceRan: true,
          faceDetected: true,
          hasFaceBlendshapes: true,
          facialIndex: 9,
          hasValidEyeLandmarks: true,
          headRollDeg: 5,
          isEyesClosed: isClosedSec,
          isPhoneLookdownGuard: isPhoneGuardSec,
          poseRan: true,
          poseDetected: true,
          severeBodySlump: false,
          gestureDetected: false,
          gestureZones: [],
          luminanceFresh: true,
          luminancePct: 74,
        });
      }
    }
  }

  engine.flushUpTo(ORACLE_EXAMPLE_DURATION_SEC * 1000, ORACLE_EXAMPLE_START_WALL_MS + ORACLE_EXAMPLE_DURATION_SEC * 1000);
  return engine;
}

// Lazy singleton cache for interactive playback & zero-allocation scrubbing
let cachedA3Full: OracleSessionEngine | null = null;
let cachedA3Gap: OracleSessionEngine | null = null;
let cachedB1Full: OracleSessionEngine | null = null;

export function getA3SyntheticSnapshot(opts: {
  simulateGap: boolean;
  cursorSec: number;
  rangeMinutes: OracleRangeMinutes;
}): OracleSeatSnapshot {
  if (opts.simulateGap) {
    if (!cachedA3Gap) cachedA3Gap = buildA3SyntheticEngine({ simulateGap: true });
    return cachedA3Gap.buildSnapshot({
      rangeMinutes: opts.rangeMinutes,
      cursorMs: Math.max(0, Math.min(ORACLE_EXAMPLE_DURATION_SEC, opts.cursorSec)) * 1000,
    });
  }
  if (!cachedA3Full) cachedA3Full = buildA3SyntheticEngine({ simulateGap: false });
  return cachedA3Full.buildSnapshot({
    rangeMinutes: opts.rangeMinutes,
    cursorMs: Math.max(0, Math.min(ORACLE_EXAMPLE_DURATION_SEC, opts.cursorSec)) * 1000,
  });
}

export function getB1SyntheticSnapshot(opts: {
  cursorSec: number;
  rangeMinutes: OracleRangeMinutes;
}): OracleSeatSnapshot {
  if (!cachedB1Full) cachedB1Full = buildB1SyntheticEngine();
  return cachedB1Full.buildSnapshot({
    rangeMinutes: opts.rangeMinutes,
    cursorMs: Math.max(0, Math.min(ORACLE_EXAMPLE_DURATION_SEC, opts.cursorSec)) * 1000,
  });
}
