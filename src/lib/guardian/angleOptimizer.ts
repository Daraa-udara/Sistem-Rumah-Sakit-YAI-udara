import {
  evaluateRoomCoverage,
  type RoomCoverageEvaluation,
} from "./geometry";
import {
  SEAT_ANCHORS,
  type OrientedBoxObstacle,
  type PrivacyScreenState,
  type VirtualCameraConfig,
} from "./roomMetadata";

export interface AngleRecommendation {
  found: boolean;
  cameraId: VirtualCameraConfig["id"] | null;
  fromYawDeg: number;
  toYawDeg: number;
  fromPitchDeg: number;
  toPitchDeg: number;
  yawDeltaDeg: number;
  pitchDeltaDeg: number;
  gainedSeatIds: string[];
  lostSeatIds: string[];
  focusedRestored: boolean;
  beforeClearCount: number;
  afterClearCount: number;
  beforeRedundantCount: number;
  afterRedundantCount: number;
  hasTradeoff: boolean;
  summary: string;
  /** Proposed cameras array (never mutates original until operator explicitly applies). */
  candidateCameras: VirtualCameraConfig[];
  candidateEvaluation: RoomCoverageEvaluation;
}

function normalizeAngleDelta(fromDeg: number, toDeg: number): number {
  let d = ((toDeg - fromDeg + 540) % 360) - 180;
  if (d < -180) d += 360;
  return Number(d.toFixed(1));
}

function aimToward(lens: [number, number, number], target: [number, number, number]): {
  yawDeg: number;
  pitchDeg: number;
} {
  const dx = target[0] - lens[0];
  const dy = target[1] - lens[1];
  const dz = target[2] - lens[2];
  const horiz = Math.max(0.01, Math.hypot(dx, dz));
  const yawDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const pitchDeg = Math.max(-72, Math.min(-16, (Math.atan2(dy, horiz) * 180) / Math.PI));
  return { yawDeg: Math.round(yawDeg), pitchDeg: Math.round(pitchDeg) };
}

/**
 * Bounded candidate search over enabled virtual cameras using the exact same
 * `evaluateRoomCoverage` visibility solver.
 *
 * Scoring priority:
 * 1. Restore focused seat to Clear without losing other seats
 * 2. Maximize unique room clear seats
 * 3. Preserve redundant coverage
 * 4. Minimize total pan/tilt adjustment
 *
 * If rotating enabled cameras cannot see through an obstacle (or no improvement exists),
 * returns `found: false` with a clear explanation of the modeled obstruction / alternative.
 */
export function findBetterCameraAngle(params: {
  cameras: readonly VirtualCameraConfig[];
  screen: PrivacyScreenState;
  focusedSeatId: string;
  customObstacles?: readonly OrientedBoxObstacle[];
}): AngleRecommendation {
  const { cameras, screen, focusedSeatId, customObstacles } = params;
  const baseline = evaluateRoomCoverage(cameras, screen, customObstacles);
  const enabledCams = cameras.filter((c) => c.enabled);
  const targetAnchor = SEAT_ANCHORS.find((s) => s.seatId === focusedSeatId) ?? SEAT_ANCHORS[3];
  const targetCenter: [number, number, number] = [
    targetAnchor.seatPos[0],
    1.15,
    targetAnchor.seatPos[1],
  ];

  const focusedAlreadyClear = baseline.seats[focusedSeatId]?.classification === "clear";

  if (enabledCams.length === 0) {
    return {
      found: false,
      cameraId: null,
      fromYawDeg: 0,
      toYawDeg: 0,
      fromPitchDeg: 0,
      toPitchDeg: 0,
      yawDeltaDeg: 0,
      pitchDeltaDeg: 0,
      gainedSeatIds: [],
      lostSeatIds: [],
      focusedRestored: false,
      beforeClearCount: baseline.clearSeatCount,
      afterClearCount: baseline.clearSeatCount,
      beforeRedundantCount: baseline.redundantSeatCount,
      afterRedundantCount: baseline.redundantSeatCount,
      hasTradeoff: false,
      summary: "No active virtual cameras enabled. Enable at least one ceiling dome to search angles.",
      candidateCameras: cameras.map((c) => ({ ...c })),
      candidateEvaluation: baseline,
    };
  }

  let bestScore = -Infinity;
  let best: AngleRecommendation | null = null;

  for (let camIdx = 0; camIdx < cameras.length; camIdx += 1) {
    const cam = cameras[camIdx];
    if (!cam.enabled) continue;

    // Build small bounded candidate grid: direct aim toward focused seat + offsets + nearby sweep
    const direct = aimToward(cam.lensPos, targetCenter);
    const candidatePairs: [number, number][] = [];
    for (const dy of [-24, -12, 0, 12, 24]) {
      for (const dp of [-10, 0, 10]) {
        candidatePairs.push([
          Math.round(direct.yawDeg + dy),
          Math.max(-72, Math.min(-18, Math.round(direct.pitchDeg + dp))),
        ]);
      }
    }
    // Also sample small adjustments around current orientation
    for (const dy of [-30, -15, 15, 30]) {
      for (const dp of [-12, 0, 12]) {
        candidatePairs.push([
          Math.round(cam.yawDeg + dy),
          Math.max(-72, Math.min(-18, Math.round(cam.pitchDeg + dp))),
        ]);
      }
    }

    for (const [candYaw, candPitch] of candidatePairs) {
      const yawDelta = normalizeAngleDelta(cam.yawDeg, candYaw);
      const pitchDelta = Number((candPitch - cam.pitchDeg).toFixed(1));
      const moveCost = Math.abs(yawDelta) + Math.abs(pitchDelta) * 1.4;
      if (moveCost < 2) continue;

      const nextCams = cameras.map((c, idx) =>
        idx === camIdx ? { ...c, yawDeg: candYaw, pitchDeg: candPitch } : { ...c },
      );
      const evalNext = evaluateRoomCoverage(nextCams, screen, customObstacles);

      const gainedSeatIds: string[] = [];
      const lostSeatIds: string[] = [];
      for (const seat of SEAT_ANCHORS) {
        const wasClear = baseline.seats[seat.seatId]?.classification === "clear";
        const nowClear = evalNext.seats[seat.seatId]?.classification === "clear";
        if (!wasClear && nowClear) gainedSeatIds.push(seat.seatId);
        if (wasClear && !nowClear) lostSeatIds.push(seat.seatId);
      }

      const focusedNowClear = evalNext.seats[focusedSeatId]?.classification === "clear";
      const focusedRestored = !focusedAlreadyClear && focusedNowClear;
      const netClearDelta = evalNext.clearSeatCount - baseline.clearSeatCount;
      const netRedundantDelta = evalNext.redundantSeatCount - baseline.redundantSeatCount;

      // Must actually improve focused seat OR increase unique clear seats (or redundancy without losing any clear seat)
      const improves =
        focusedRestored ||
        netClearDelta > 0 ||
        (focusedAlreadyClear && netClearDelta === 0 && lostSeatIds.length === 0 && netRedundantDelta > 0);
      if (!improves) continue;

      // Priority scoring:
      // 1) Restoring focused seat without losing any other seat
      // 2) Maximizing unique clear seats
      // 3) Preserving redundancy
      // 4) Minimizing adjustment angle
      const score =
        (focusedRestored ? 10_000 : 0) +
        (focusedRestored && lostSeatIds.length === 0 ? 5_000 : 0) +
        netClearDelta * 1_200 -
        lostSeatIds.length * 900 +
        netRedundantDelta * 120 -
        moveCost * 2;

      if (score > bestScore) {
        bestScore = score;
        const hasTradeoff = lostSeatIds.length > 0;
        const gainedText = gainedSeatIds.length ? `gains ${gainedSeatIds.join(", ")}` : "improves redundancy";
        const lostText = lostSeatIds.length ? `, loses ${lostSeatIds.join(", ")}` : ", with zero seats lost";
        best = {
          found: true,
          cameraId: cam.id,
          fromYawDeg: cam.yawDeg,
          toYawDeg: candYaw,
          fromPitchDeg: cam.pitchDeg,
          toPitchDeg: candPitch,
          yawDeltaDeg: yawDelta,
          pitchDeltaDeg: pitchDelta,
          gainedSeatIds,
          lostSeatIds,
          focusedRestored,
          beforeClearCount: baseline.clearSeatCount,
          afterClearCount: evalNext.clearSeatCount,
          beforeRedundantCount: baseline.redundantSeatCount,
          afterRedundantCount: evalNext.redundantSeatCount,
          hasTradeoff,
          summary: `Rotate ${cam.id} (${yawDelta >= 0 ? "+" : ""}${yawDelta}° pan, ${pitchDelta >= 0 ? "+" : ""}${pitchDelta}° tilt): ${gainedText}${lostText}.`,
          candidateCameras: nextCams,
          candidateEvaluation: evalNext,
        };
      }
    }
  }

  if (best) return best;

  const focusedSummary = baseline.seats[focusedSeatId];
  const disabledAlternatives = cameras.filter((c) => !c.enabled).map((c) => c.id);
  const blockedInfo =
    focusedSummary?.classification === "blocked"
      ? `Rotating active lenses cannot see through the modeled obstruction blocking ${focusedSeatId}.`
      : focusedAlreadyClear
        ? `${focusedSeatId} is already clearly covered in the current layout.`
        : `No enabled camera angle improves ${focusedSeatId} within modeled range.`;
  const altHint =
    disabledAlternatives.length > 0
      ? ` Consider enabling another virtual ceiling vantage point (${disabledAlternatives.join(", ")}) or adjusting the modeled obstruction.`
      : " Consider an alternative ceiling vantage point or repositioning the modeled obstacle in the planner.";

  return {
    found: false,
    cameraId: null,
    fromYawDeg: 0,
    toYawDeg: 0,
    fromPitchDeg: 0,
    toPitchDeg: 0,
    yawDeltaDeg: 0,
    pitchDeltaDeg: 0,
    gainedSeatIds: [],
    lostSeatIds: [],
    focusedRestored: false,
    beforeClearCount: baseline.clearSeatCount,
    afterClearCount: baseline.clearSeatCount,
    beforeRedundantCount: baseline.redundantSeatCount,
    afterRedundantCount: baseline.redundantSeatCount,
    hasTradeoff: false,
    summary: `${blockedInfo}${altHint}`,
    candidateCameras: cameras.map((c) => ({ ...c })),
    candidateEvaluation: baseline,
  };
}
