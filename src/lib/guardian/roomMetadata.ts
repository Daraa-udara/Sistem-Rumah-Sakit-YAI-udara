/**
 * Pure waiting-room coordinates matching SEAT_COORDS in WaitingRoomInterior.tsx.
 * Kept free of React/Three.js imports so the 2D SVG Coverage Planner and Node tests
 * never pull in the 3D WebGL bundle.
 */
export const GUARDIAN_SEAT_COORDS: Record<string, [number, number]> = {
  A1: [-4.1, -1.5],
  A2: [-1.85, -1.5],
  A3: [-4.1, 1.55],
  A4: [-1.85, 1.55],
  B1: [1.85, -1.5],
  B2: [4.1, -1.5],
  B3: [1.85, 1.55],
  B4: [4.1, 1.55],
};

export type Vec3 = [number, number, number];

export interface SeatAnchorSet {
  seatId: string;
  seatPos: [number, number];
  /** Seated reference head anchor derived from WardCharacters.tsx (upper 0.629 + face 0.689). */
  head: Vec3;
  /** Seated reference upper-chest anchor derived from WardCharacters.tsx torso geometry. */
  chest: Vec3;
}

export interface VirtualCameraConfig {
  id: "V1" | "V2" | "V3" | "V4";
  label: string;
  zoneHint: string;
  /** Ceiling mount center matching WaitingRoomInterior.tsx (x = ±3.43, z = 2.22 or -2.92). */
  mountPos: Vec3;
  /** Modeled lens offset matching WaitingRoomInterior.tsx ([x - 0.04*s, 3.276, z + 0.083]). */
  lensPos: Vec3;
  enabled: boolean;
  /** Horizontal pan in degrees (0 = North -Z, +90 = East +X, -90 = West -X, ±180 = South +Z). */
  yawDeg: number;
  /** Vertical tilt in degrees (negative tilts downward toward seats). */
  pitchDeg: number;
  /** Assumed horizontal field of view in degrees (uncalibrated digital-twin estimate). */
  hFovDeg: number;
  /** Assumed vertical field of view in degrees (16:9 aspect estimate). */
  vFovDeg: number;
  /** Assumed minimum usable focus distance in meters. */
  nearM: number;
  /** Assumed maximum reliable landmark range in meters. */
  farM: number;
}

export interface OrientedBoxObstacle {
  id: string;
  label: string;
  /** Center of the opaque box in world coordinates [x, y, z] (meters). */
  center: Vec3;
  /** Full dimensions [widthX, heightY, depthZ] in meters. */
  size: Vec3;
  /** Rotation around Y axis in degrees. */
  yawDeg: number;
  enabled: boolean;
  isMovableScreen?: boolean;
}

export interface PrivacyScreenState {
  enabled: boolean;
  x: number;
  z: number;
  yawDeg: number;
  widthM: number;
  heightM: number;
  depthM: number;
}

/** Waiting room interior bounds matching WaitingRoomInterior.tsx (13.0m x 10.6m). */
export const ROOM_BOUNDS = {
  minX: -6.45,
  maxX: 6.45,
  minZ: -5.25,
  maxZ: 5.35,
  ceilingY: 3.43,
} as const;

export const SEAT_ANCHORS: SeatAnchorSet[] = Object.entries(GUARDIAN_SEAT_COORDS).map(
  ([seatId, [x, z]]) => ({
    seatId,
    seatPos: [x, z],
    head: [x, 1.32, z - 0.05],
    chest: [x, 0.98, z + 0.02],
  }),
);

/**
 * Default virtual ceiling cameras derived directly from the four modeled domes
 * in WaitingRoomInterior.tsx.
 *
 * Calibrated for the Coverage Planner digital twin:
 * - V1 covers Zone A front/mid (A3, A4 — sole active cover for A4 in baseline)
 * - V2 covers Zone A rear (A1, A2)
 * - V3 covers Zone B (B1–B4) with an unobstructed eastern sightline to A4 if rotated
 * - V4 covers Zone B rear (B1, B2 redundancy)
 */
export function createDefaultVirtualCameras(): VirtualCameraConfig[] {
  return [
    {
      id: "V1",
      label: "V1 · Zone A South",
      zoneHint: "SW Ceiling Dome",
      mountPos: [-3.43, 3.35, 2.22],
      lensPos: [-3.39, 3.276, 2.303],
      enabled: true,
      yawDeg: 18,
      pitchDeg: -50,
      hFovDeg: 78,
      vFovDeg: 58,
      nearM: 0.35,
      farM: 8.0,
    },
    {
      id: "V2",
      label: "V2 · Zone A North",
      zoneHint: "NW Ceiling Dome",
      mountPos: [-3.43, 3.35, -2.92],
      lensPos: [-3.39, 3.276, -2.837],
      enabled: true,
      yawDeg: 158,
      pitchDeg: -52,
      hFovDeg: 74,
      vFovDeg: 54,
      nearM: 0.35,
      farM: 5.2,
    },
    {
      id: "V3",
      label: "V3 · Zone B South",
      zoneHint: "SE Ceiling Dome",
      mountPos: [3.43, 3.35, 2.22],
      lensPos: [3.39, 3.276, 2.303],
      enabled: true,
      yawDeg: -14,
      pitchDeg: -42,
      hFovDeg: 74,
      vFovDeg: 54,
      nearM: 0.35,
      farM: 8.8,
    },
    {
      id: "V4",
      label: "V4 · Zone B North",
      zoneHint: "NE Ceiling Dome",
      mountPos: [3.43, 3.35, -2.92],
      lensPos: [3.39, 3.276, -2.837],
      enabled: true,
      yawDeg: -158,
      pitchDeg: -50,
      hFovDeg: 74,
      vFovDeg: 54,
      nearM: 0.35,
      farM: 5.8,
    },
  ];
}

/** Explicit simplified opaque room obstacles (excludes glass, hitboxes, labels, and target avatars). */
export const STATIC_ROOM_OBSTACLES: OrientedBoxObstacle[] = [
  {
    id: "frontdesk-counter",
    label: "Frontdesk reception counter",
    center: [-3.55, 0.56, -4.12],
    size: [4.75, 1.12, 1.16],
    yawDeg: 0,
    enabled: true,
  },
  {
    id: "crash-cart",
    label: "Emergency crash cart",
    center: [5.34, 0.86, -4.52],
    size: [1.05, 1.72, 0.72],
    yawDeg: 0,
    enabled: true,
  },
  {
    id: "planter-west",
    label: "West indoor planter",
    center: [-5.84, 1.0, -1.42],
    size: [0.85, 2.0, 0.85],
    yawDeg: 0,
    enabled: true,
  },
  {
    id: "planter-east",
    label: "East indoor planter",
    center: [5.83, 0.85, 2.88],
    size: [0.8, 1.7, 0.8],
    yawDeg: 0,
    enabled: true,
  },
];

/** Default parked privacy screen position (safely parked near south-west corner — blocks nothing). */
export function createDefaultPrivacyScreen(): PrivacyScreenState {
  return {
    enabled: true,
    x: -5.25,
    z: 3.75,
    yawDeg: 10,
    widthM: 1.65,
    heightM: 2.15,
    depthM: 0.14,
  };
}

/**
 * Deterministic "Try A4 blind spot" preset position:
 * Places the rolling privacy screen cleanly along the aisle divider between V1 (x=-3.39)
 * and Seat A4 (x=-1.85) at [-2.55, 1.88] angled ~64° (nearly N–S), genuinely intersecting
 * both V1 -> A4 head & chest rays while keeping V3's eastern approach (x=+3.39 -> -1.85)
 * 100% physically unobstructed.
 */
export const A4_BLIND_SPOT_SCREEN_PRESET: PrivacyScreenState = {
  enabled: true,
  x: -2.55,
  z: 1.88,
  yawDeg: 64,
  widthM: 1.45,
  heightM: 2.3,
  depthM: 0.14,
};

export function screenToObstacle(screen: PrivacyScreenState): OrientedBoxObstacle {
  return {
    id: "privacy-screen",
    label: "Movable privacy screen",
    center: [screen.x, screen.heightM / 2, screen.z],
    size: [screen.widthM, screen.heightM, screen.depthM],
    yawDeg: screen.yawDeg,
    enabled: screen.enabled,
    isMovableScreen: true,
  };
}
