import { SANDBOX_SEAT_ORDER, type SandboxCameraId, type SandboxSeatId } from "./config";
import type {
  SandboxAnchorId,
  SandboxRouteGeometry,
  SandboxSeatPlacementMap,
} from "./types";

/**
 * Pure Three.js-free layout, camera coverage, and dynamic route geometry for Hospital Sandbox.
 *
 * - Never mutates `SEAT_COORDS` or `WAITING_SEAT_LAYOUT`.
 * - Keeps logical seat IDs (A1–B4) strictly separate from physical room anchors.
 * - Includes the 8 original architectural seat anchors plus 2 validated extra snap positions
 *   (X1, X2) so operators can move or swap seats without overlapping walls, desk, aisles, or doors.
 */

export interface PhysicalAnchorSpec {
  id: SandboxAnchorId;
  label: string;
  x: number;
  z: number;
  zone: "A" | "B";
  isOriginal: boolean;
  /** Assumed virtual cameras covering this physical anchor (V1: A1/A2, V2: A3/A4, V3: B1/B2, V4: B3/B4). */
  coveredByCameras: readonly SandboxCameraId[];
}

export const SANDBOX_PHYSICAL_ANCHORS: Record<SandboxAnchorId, PhysicalAnchorSpec> = {
  A1: { id: "A1", label: "Zone A North-West", x: -4.1, z: -1.5, zone: "A", isOriginal: true, coveredByCameras: ["V1"] },
  A2: { id: "A2", label: "Zone A North-Aisle", x: -1.85, z: -1.5, zone: "A", isOriginal: true, coveredByCameras: ["V1"] },
  A3: { id: "A3", label: "Zone A South-West", x: -4.1, z: 1.55, zone: "A", isOriginal: true, coveredByCameras: ["V2"] },
  A4: { id: "A4", label: "Zone A South-Aisle", x: -1.85, z: 1.55, zone: "A", isOriginal: true, coveredByCameras: ["V2"] },
  B1: { id: "B1", label: "Zone B North-Aisle", x: 1.85, z: -1.5, zone: "B", isOriginal: true, coveredByCameras: ["V3"] },
  B2: { id: "B2", label: "Zone B North-East", x: 4.1, z: -1.5, zone: "B", isOriginal: true, coveredByCameras: ["V3"] },
  B3: { id: "B3", label: "Zone B South-Aisle", x: 1.85, z: 1.55, zone: "B", isOriginal: true, coveredByCameras: ["V4"] },
  B4: { id: "B4", label: "Zone B South-East", x: 4.1, z: 1.55, zone: "B", isOriginal: true, coveredByCameras: ["V4"] },
  X1: { id: "X1", label: "Zone A Mid-Aisle Alt", x: -2.0, z: 0.05, zone: "A", isOriginal: false, coveredByCameras: ["V2"] },
  X2: { id: "X2", label: "Zone B Mid-Aisle Alt", x: 2.0, z: 0.05, zone: "B", isOriginal: false, coveredByCameras: ["V4"] },
};

export const ALL_ANCHOR_IDS: readonly SandboxAnchorId[] = [
  "A1",
  "A2",
  "A3",
  "A4",
  "B1",
  "B2",
  "B3",
  "B4",
  "X1",
  "X2",
];

export const SANDBOX_DISPATCH_START: readonly [number, number, number] = [-1.58, 0.04, -3.06];
export const SANDBOX_INTAKE_RESPONSE_STOP: readonly [number, number, number] = [-3.9, 0.04, -3.06];

export const SANDBOX_CAMERA_TABLE: Record<
  SandboxCameraId,
  { id: SandboxCameraId; label: string; x: number; z: number; coveredOriginalPairs: string }
> = {
  V1: { id: "V1", label: "V1 · Zone A North", x: -3.43, z: -2.92, coveredOriginalPairs: "A1 / A2" },
  V2: { id: "V2", label: "V2 · Zone A South", x: -3.43, z: 2.22, coveredOriginalPairs: "A3 / A4 (+X1)" },
  V3: { id: "V3", label: "V3 · Zone B North", x: 3.43, z: -2.92, coveredOriginalPairs: "B1 / B2" },
  V4: { id: "V4", label: "V4 · Zone B South", x: 3.43, z: 2.22, coveredOriginalPairs: "B3 / B4 (+X2)" },
};

export function createOriginalLayout(): SandboxSeatPlacementMap {
  return {
    A1: "A1",
    A2: "A2",
    A3: "A3",
    A4: "A4",
    B1: "B1",
    B2: "B2",
    B3: "B3",
    B4: "B4",
  };
}

function sumXZ(pts: readonly (readonly [number, number, number])[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
  }
  return Math.round(len * 100) / 100;
}

/**
 * Computes exact walkable aisle route & rounded integer one-way walk seconds for any physical anchor.
 * Matches `WaitingRoomInterior.tsx` `nurseRoute(seatId, false)` for all 8 original anchors:
 *   A1 = 7.88 units (4s @ 2 u/s)
 *   A2 = 5.30 units (3s @ 2 u/s)
 *   A4 = 8.35 units (5s @ 2 u/s)
 *   B2 = 7.88 units (4s @ 2 u/s)
 */
export function computeRouteForAnchor(
  anchorId: SandboxAnchorId | "INTAKE",
  speedUnitsPerSec: number,
): SandboxRouteGeometry {
  const safeSpeed = Math.max(0.25, speedUnitsPerSec);

  if (anchorId === "INTAKE") {
    const pts: (readonly [number, number, number])[] = [
      SANDBOX_DISPATCH_START,
      SANDBOX_INTAKE_RESPONSE_STOP,
    ];
    const len = sumXZ(pts);
    return {
      anchorId: "A1", // placeholder typing not used for intake
      points: pts,
      outboundLengthUnits: len,
      travelSec: Math.max(1, Math.ceil(len / safeSpeed)),
    };
  }

  const anchor = SANDBOX_PHYSICAL_ANCHORS[anchorId];
  const { x, z } = anchor;
  const inner = Math.abs(x) < 3;
  const junction: readonly [number, number, number] = [0, 0.04, -3.06];
  const aisle: readonly [number, number, number] = [0, 0.04, z + 1.04];
  const stop: readonly [number, number, number] = [
    x - Math.sign(x) * (inner ? 0.97 : 0.4),
    0.04,
    z + (inner ? 0.34 : 1.04),
  ];
  const pts: (readonly [number, number, number])[] = [
    SANDBOX_DISPATCH_START,
    junction,
    aisle,
    stop,
  ];
  const len = sumXZ(pts);
  return {
    anchorId,
    points: pts,
    outboundLengthUnits: len,
    travelSec: Math.max(1, Math.ceil(len / safeSpeed)),
  };
}

/** Validates that every logical seat maps to a distinct, valid physical anchor. */
export function validateLayout(layout: SandboxSeatPlacementMap): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const used = new Map<SandboxAnchorId, SandboxSeatId>();
  for (const seatId of SANDBOX_SEAT_ORDER) {
    const anchor = layout[seatId];
    if (!anchor || !SANDBOX_PHYSICAL_ANCHORS[anchor]) {
      errors.push(`Seat ${seatId} references invalid physical position "${String(anchor)}".`);
      continue;
    }
    const prior = used.get(anchor);
    if (prior) {
      errors.push(`Physical position ${anchor} is occupied by both ${prior} and ${seatId}.`);
    } else {
      used.set(anchor, seatId);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Moves a logical seat to a target physical anchor (automatically swapping if occupied!).
 * Returns a new immutable layout without mutating inputs.
 */
export function moveOrSwapSeatInLayout(
  layout: SandboxSeatPlacementMap,
  seatId: SandboxSeatId,
  targetAnchor: SandboxAnchorId,
): SandboxSeatPlacementMap {
  if (!SANDBOX_PHYSICAL_ANCHORS[targetAnchor]) return layout;
  const currentAnchor = layout[seatId];
  if (currentAnchor === targetAnchor) return layout;

  const next: SandboxSeatPlacementMap = { ...layout };
  const occupant = SANDBOX_SEAT_ORDER.find((id) => layout[id] === targetAnchor);
  next[seatId] = targetAnchor;
  if (occupant) {
    next[occupant] = currentAnchor;
  }
  return next;
}

/** Interpolates a nurse token's X/Z position along a polyline at progress u in [0, 1]. */
export function interpolateRouteXZ(
  points: readonly (readonly [number, number, number])[],
  u: number,
  reverse = false,
): { x: number; z: number } {
  if (points.length === 0) return { x: SANDBOX_DISPATCH_START[0], z: SANDBOX_DISPATCH_START[2] };
  const ordered = reverse ? [...points].reverse() : points;
  const clamped = Math.max(0, Math.min(1, u));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < ordered.length; i++) {
    const d = Math.hypot(ordered[i][0] - ordered[i - 1][0], ordered[i][2] - ordered[i - 1][2]);
    segLens.push(d);
    total += d;
  }
  if (total <= 1e-6) return { x: ordered[0][0], z: ordered[0][2] };
  let rem = clamped * total;
  for (let i = 0; i < segLens.length; i++) {
    if (rem <= segLens[i] || i === segLens.length - 1) {
      const f = segLens[i] > 1e-6 ? Math.min(1, rem / segLens[i]) : 1;
      const a = ordered[i];
      const b = ordered[i + 1];
      return {
        x: a[0] + (b[0] - a[0]) * f,
        z: a[2] + (b[2] - a[2]) * f,
      };
    }
    rem -= segLens[i];
  }
  const last = ordered[ordered.length - 1];
  return { x: last[0], z: last[2] };
}
