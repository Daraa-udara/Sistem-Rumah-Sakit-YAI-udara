/**
 * Pure Three.js-free geometry helpers for Emergency Command Mode.
 *
 * Uses the exact coordinate system of `WaitingRoomInterior.tsx` (`SEAT_COORDS`,
 * `FRONTDESK_STATION`, `DOCTOR_DOOR`, and `nurseRoute`) so 2D SVG locators,
 * 3D routes, camera framing, and route-length calculations stay 100% synchronized
 * without pulling Three.js into non-3D bundles.
 */

export type Vec3 = readonly [number, number, number];

export const EMERGENCY_SEAT_COORDS: Record<string, readonly [number, number]> = {
  A1: [-4.1, -1.5],
  A2: [-1.85, -1.5],
  A3: [-4.1, 1.55],
  A4: [-1.85, 1.55],
  B1: [1.85, -1.5],
  B2: [4.1, -1.5],
  B3: [1.85, 1.55],
  B4: [4.1, 1.55],
};

export const EMERGENCY_FRONTDESK = {
  x: -3.0,
  z: -4.1,
  width: 2.8,
  depth: 0.72,
  routeStartX: -1.58,
  routeStartZ: -3.06,
} as const;

export const EMERGENCY_DOCTOR_DOOR = {
  x: 3.1,
  z: -5.22,
  width: 2.4,
} as const;

export function isValidEmergencySeatId(seatId: string): boolean {
  return Object.prototype.hasOwnProperty.call(EMERGENCY_SEAT_COORDS, seatId);
}

export interface ComputedNurseRoute {
  seatId: string;
  outboundPoints: Vec3[];
  returnPoints: Vec3[];
  fullPoints: Vec3[];
  facingRad: number;
  /** Exact sum of consecutive outbound X/Z segment lengths in scene units (never hardcoded!). */
  outboundLengthUnits: number;
  /** Exact sum of full outbound + ER-bay return X/Z segment lengths in scene units. */
  fullLengthUnits: number;
}

function sumXZLength(pts: readonly Vec3[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
  }
  return Math.round(total * 100) / 100;
}

/**
 * Computes the exact modeled nurse route for a validated seat ID.
 * Returns `null` for unknown seat IDs (never silently falls back to A4!).
 */
export function computeEmergencyNurseRoute(seatId: string): ComputedNurseRoute | null {
  const coords = EMERGENCY_SEAT_COORDS[seatId];
  if (!coords) return null;
  const [x, z] = coords;
  const inner = Math.abs(x) < 3;
  const start: Vec3 = [EMERGENCY_FRONTDESK.routeStartX, 0.04, EMERGENCY_FRONTDESK.routeStartZ];
  const junction: Vec3 = [0, 0.04, -3.06];
  const aisle: Vec3 = [0, 0.04, z + 1.04];
  const stop: Vec3 = [
    x - Math.sign(x) * (inner ? 0.97 : 0.4),
    0.04,
    z + (inner ? 0.34 : 1.04),
  ];

  const outboundPoints: Vec3[] = [start, junction, aisle, stop];
  const returnPoints: Vec3[] = [
    stop,
    aisle,
    junction,
    [EMERGENCY_DOCTOR_DOOR.x, 0.04, junction[2]],
    [EMERGENCY_DOCTOR_DOOR.x, 0.04, EMERGENCY_DOCTOR_DOOR.z + 0.7],
  ];
  const fullPoints: Vec3[] = [...outboundPoints, ...returnPoints.slice(1)];

  return {
    seatId,
    outboundPoints,
    returnPoints,
    fullPoints,
    facingRad: Math.atan2(x - stop[0], z - stop[2]),
    outboundLengthUnits: sumXZLength(outboundPoints),
    fullLengthUnits: sumXZLength(fullPoints),
  };
}

export interface CameraFramingPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

/**
 * Returns a clear, unobstructed three-quarter architectural cutaway framing pose
 * for any seat A1–B4, showing the patient, chair, aisle, and neighboring landmarks
 * without clipping walls or roof.
 */
export function computeSeatFramingPose(seatId: string): CameraFramingPose | null {
  const coords = EMERGENCY_SEAT_COORDS[seatId];
  if (!coords) return null;
  const [x, z] = coords;
  const sideSign = x < 0 ? 1 : -1;
  // Pull camera slightly toward center aisle and south-above at a comfortable 3/4 angle
  const camX = x + sideSign * 3.1;
  const camY = 5.4;
  const camZ = z + 4.9;
  const targetX = x * 0.85;
  const targetY = 0.85;
  const targetZ = z - 0.15;
  return {
    position: [
      Math.round(camX * 100) / 100,
      camY,
      Math.round(camZ * 100) / 100,
    ],
    target: [
      Math.round(targetX * 100) / 100,
      targetY,
      Math.round(targetZ * 100) / 100,
    ],
    fov: 40,
  };
}

export const ROOM_OVERVIEW_FRAMING: CameraFramingPose = {
  position: [5.4, 10.6, 12.8],
  target: [0, 0.75, -0.3],
  fov: 43,
};
