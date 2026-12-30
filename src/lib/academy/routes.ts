import { ACADEMY_CONFIG, ACADEMY_SEAT_IDS, type AcademySeatId } from "./config";

/**
 * Pure Three.js-free room coordinates & walkable nurse routes matching `WaitingRoomInterior.tsx`.
 * Validates every seat ID explicitly (never silently defaults to A4!).
 *
 * Verified outbound distances & one-way travel times @ 2 scene units/s (ceil):
 *   A1 = 7.88 u -> 4 s    B1 = 5.30 u -> 3 s
 *   A2 = 5.30 u -> 3 s    B2 = 7.88 u -> 4 s
 *   A3 = 10.93 u -> 6 s   B3 = 8.35 u -> 5 s
 *   A4 = 8.35 u -> 5 s    B4 = 10.93 u -> 6 s
 */

export const ACADEMY_SEAT_COORDS: Record<AcademySeatId, readonly [number, number]> = {
  A1: [-4.1, -1.5],
  A2: [-1.85, -1.5],
  A3: [-4.1, 1.55],
  A4: [-1.85, 1.55],
  B1: [1.85, -1.5],
  B2: [4.1, -1.5],
  B3: [1.85, 1.55],
  B4: [4.1, 1.55],
};

export const ACADEMY_DISPATCH_START: readonly [number, number, number] = [-1.58, 0.04, -3.06];

export interface AcademyNurseRouteSpec {
  seatId: AcademySeatId;
  points: readonly (readonly [number, number, number])[];
  outboundLengthUnits: number;
  oneWayTravelSec: number;
  oneWayTravelMs: number;
  seatFacingRad: number;
}

export function isValidAcademySeatId(seatId: string): seatId is AcademySeatId {
  return (ACADEMY_SEAT_IDS as readonly string[]).includes(seatId);
}

export function computeAcademyNurseRoute(seatId: AcademySeatId): AcademyNurseRouteSpec {
  if (!isValidAcademySeatId(seatId)) {
    throw new Error(`Invalid Academy seat ID: ${String(seatId)}`);
  }
  const [x, z] = ACADEMY_SEAT_COORDS[seatId];
  const inner = Math.abs(x) < 3;
  const junction: readonly [number, number, number] = [0, 0.04, -3.06];
  const aisle: readonly [number, number, number] = [0, 0.04, z + 1.04];
  const stop: readonly [number, number, number] = [
    x - Math.sign(x) * (inner ? 0.97 : 0.4),
    0.04,
    z + (inner ? 0.34 : 1.04),
  ];
  const points = [ACADEMY_DISPATCH_START, junction, aisle, stop] as const;

  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
  }
  const roundedLen = Math.round(len * 100) / 100;
  const oneWayTravelSec = Math.max(1, Math.ceil(roundedLen / ACADEMY_CONFIG.travelSpeedUnitsPerSec));
  const seatFacingRad = Math.atan2(x - stop[0], z - stop[2]);

  return {
    seatId,
    points,
    outboundLengthUnits: roundedLen,
    oneWayTravelSec,
    oneWayTravelMs: oneWayTravelSec * 1000,
    seatFacingRad,
  };
}

/** Deterministic interpolation along an outbound or reversed return polyline at u in [0, 1]. */
export function sampleAcademyRoutePose(
  points: readonly (readonly [number, number, number])[],
  u: number,
  reverse = false,
): { x: number; z: number; facingRad: number } {
  const ordered = reverse ? [...points].reverse() : points;
  const clamped = Math.max(0, Math.min(1, u));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < ordered.length; i++) {
    const d = Math.hypot(ordered[i][0] - ordered[i - 1][0], ordered[i][2] - ordered[i - 1][2]);
    segLens.push(d);
    total += d;
  }
  if (total <= 1e-6) {
    return { x: ordered[0][0], z: ordered[0][2], facingRad: 0 };
  }
  let rem = clamped * total;
  for (let i = 0; i < segLens.length; i++) {
    if (rem <= segLens[i] || i === segLens.length - 1) {
      const a = ordered[i];
      const b = ordered[i + 1];
      const f = segLens[i] > 1e-6 ? Math.min(1, rem / segLens[i]) : 1;
      return {
        x: a[0] + (b[0] - a[0]) * f,
        z: a[2] + (b[2] - a[2]) * f,
        facingRad: Math.atan2(b[0] - a[0], b[2] - a[2]),
      };
    }
    rem -= segLens[i];
  }
  const last = ordered[ordered.length - 1];
  return { x: last[0], z: last[2], facingRad: 0 };
}
