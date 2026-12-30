import {
  SEAT_ANCHORS,
  STATIC_ROOM_OBSTACLES,
  screenToObstacle,
  type OrientedBoxObstacle,
  type PrivacyScreenState,
  type SeatAnchorSet,
  type Vec3,
  type VirtualCameraConfig,
} from "./roomMetadata";

const DEG2RAD = Math.PI / 180;

export type AnchorVisibilityReason =
  | "visible"
  | "behind_camera"
  | "too_close"
  | "out_of_range"
  | "outside_frustum"
  | "blocked_by_obstacle"
  | "camera_disabled";

export interface AnchorRayResult {
  anchor: "head" | "chest";
  target: Vec3;
  visible: boolean;
  inFrustum: boolean;
  reason: AnchorVisibilityReason;
  distanceM: number;
  hitPoint?: Vec3;
  hitDistanceM?: number;
  blockedById?: string;
  blockedByLabel?: string;
}

export type SeatCoverageClass =
  | "clear"
  | "partial"
  | "blocked"
  | "outside_view"
  | "disabled";

export interface CameraSeatCoverage {
  cameraId: VirtualCameraConfig["id"];
  seatId: string;
  classification: SeatCoverageClass;
  head: AnchorRayResult;
  chest: AnchorRayResult;
  reasonText: string;
}

export interface RoomSeatCoverageSummary {
  seatId: string;
  /** Best single-camera classification across all enabled cameras. */
  classification: SeatCoverageClass;
  /** IDs of active cameras that see BOTH head & chest anchors clearly. */
  clearCameraIds: VirtualCameraConfig["id"][];
  /** IDs of active cameras that see exactly ONE anchor clearly. */
  partialCameraIds: VirtualCameraConfig["id"][];
  /** IDs of active cameras whose in-view rays hit an obstacle. */
  blockedCameraIds: VirtualCameraConfig["id"][];
  /** True when >= 2 active cameras independently see both anchors clearly. */
  redundant: boolean;
  perCamera: Record<string, CameraSeatCoverage>;
}

export interface RoomCoverageEvaluation {
  activeCameraCount: number;
  /** Unique seats where at least ONE single enabled camera sees BOTH head and chest clearly. */
  clearSeatCount: number;
  /** Unique seats where best single camera is partial (includes complementary partial views!). */
  partialSeatCount: number;
  blockedSeatCount: number;
  outsideSeatCount: number;
  redundantSeatCount: number;
  totalSeats: number;
  seats: Record<string, RoomSeatCoverageSummary>;
  byCamera: Record<string, Record<string, CameraSeatCoverage>>;
}

export interface CameraBasis {
  forward: Vec3;
  right: Vec3;
  up: Vec3;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-8) return [0, 0, -1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * Pure deterministic orthonormal basis from yaw/pitch degrees.
 * yaw=0 -> North (-Z), yaw=+90 -> East (+X), pitch<0 -> downward.
 */
export function computeCameraBasis(yawDeg: number, pitchDeg: number): CameraBasis {
  const yaw = yawDeg * DEG2RAD;
  const pitch = Math.max(-85, Math.min(20, pitchDeg)) * DEG2RAD;
  const cp = Math.cos(pitch);
  const forward: Vec3 = normalize([
    Math.sin(yaw) * cp,
    Math.sin(pitch),
    -Math.cos(yaw) * cp,
  ]);
  const right: Vec3 = normalize([Math.cos(yaw), 0, Math.sin(yaw)]);
  const up: Vec3 = normalize(cross(right, forward));
  return { forward, right, up };
}

/**
 * Finite segment [origin -> target] intersection against a Y-rotated Oriented Bounding Box.
 * Returns normalized parameter `t ∈ (0.001, 0.999)` of the FIRST hit strictly between lens and target,
 * so geometry behind the target NEVER blocks visibility.
 */
export function intersectSegmentOBB(
  origin: Vec3,
  target: Vec3,
  box: OrientedBoxObstacle,
): { t: number; hitPoint: Vec3 } | null {
  if (!box.enabled) return null;

  // Transform segment into box local coordinates (translate by -center, rotate by -yawDeg)
  const rad = -box.yawDeg * DEG2RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  const ox = origin[0] - box.center[0];
  const oy = origin[1] - box.center[1];
  const oz = origin[2] - box.center[2];
  const localOrigin: Vec3 = [ox * c - oz * s, oy, ox * s + oz * c];

  const tx = target[0] - box.center[0];
  const ty = target[1] - box.center[1];
  const tz = target[2] - box.center[2];
  const localTarget: Vec3 = [tx * c - tz * s, ty, tx * s + tz * c];

  const dir = sub(localTarget, localOrigin);
  const half: Vec3 = [box.size[0] * 0.5, box.size[1] * 0.5, box.size[2] * 0.5];

  let tMin = 0.001;
  let tMax = 0.999;

  for (let axis = 0; axis < 3; axis += 1) {
    const o = localOrigin[axis];
    const d = dir[axis];
    const h = half[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < -h || o > h) return null;
    } else {
      let t1 = (-h - o) / d;
      let t2 = (h - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }

  if (tMin < 0.001 || tMin > 0.999) return null;
  const hitPoint: Vec3 = [
    origin[0] + (target[0] - origin[0]) * tMin,
    origin[1] + (target[1] - origin[1]) * tMin,
    origin[2] + (target[2] - origin[2]) * tMin,
  ];
  return { t: tMin, hitPoint };
}

export function evaluateAnchorRay(
  camera: VirtualCameraConfig,
  basis: CameraBasis,
  anchorName: "head" | "chest",
  target: Vec3,
  obstacles: readonly OrientedBoxObstacle[],
): AnchorRayResult {
  const delta = sub(target, camera.lensPos);
  const distM = Math.hypot(delta[0], delta[1], delta[2]);

  if (!camera.enabled) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: false,
      reason: "camera_disabled",
      distanceM: Number(distM.toFixed(2)),
    };
  }

  const localZ = dot(delta, basis.forward);
  if (localZ <= 0.001) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: false,
      reason: "behind_camera",
      distanceM: Number(distM.toFixed(2)),
    };
  }
  if (localZ < camera.nearM) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: false,
      reason: "too_close",
      distanceM: Number(distM.toFixed(2)),
    };
  }
  if (distM > camera.farM) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: false,
      reason: "out_of_range",
      distanceM: Number(distM.toFixed(2)),
    };
  }

  const localX = dot(delta, basis.right);
  const localY = dot(delta, basis.up);
  const maxTanH = Math.tan((camera.hFovDeg * 0.5) * DEG2RAD);
  const maxTanV = Math.tan((camera.vFovDeg * 0.5) * DEG2RAD);

  if (Math.abs(localX) / localZ > maxTanH || Math.abs(localY) / localZ > maxTanV) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: false,
      reason: "outside_frustum",
      distanceM: Number(distM.toFixed(2)),
    };
  }

  // In-frustum ray: test finite segment against all explicit opaque obstacles and record closest hit
  let closestT = Infinity;
  let closestHit: Vec3 | undefined;
  let closestObs: OrientedBoxObstacle | undefined;

  for (const obs of obstacles) {
    const hit = intersectSegmentOBB(camera.lensPos, target, obs);
    if (hit && hit.t < closestT) {
      closestT = hit.t;
      closestHit = hit.hitPoint;
      closestObs = obs;
    }
  }

  if (closestObs && closestHit) {
    return {
      anchor: anchorName,
      target,
      visible: false,
      inFrustum: true,
      reason: "blocked_by_obstacle",
      distanceM: Number(distM.toFixed(2)),
      hitPoint: closestHit,
      hitDistanceM: Number((distM * closestT).toFixed(2)),
      blockedById: closestObs.id,
      blockedByLabel: closestObs.label,
    };
  }

  return {
    anchor: anchorName,
    target,
    visible: true,
    inFrustum: true,
    reason: "visible",
    distanceM: Number(distM.toFixed(2)),
  };
}

export function evaluateCameraSeat(
  camera: VirtualCameraConfig,
  seat: SeatAnchorSet,
  obstacles: readonly OrientedBoxObstacle[],
  basis = computeCameraBasis(camera.yawDeg, camera.pitchDeg),
): CameraSeatCoverage {
  const head = evaluateAnchorRay(camera, basis, "head", seat.head, obstacles);
  const chest = evaluateAnchorRay(camera, basis, "chest", seat.chest, obstacles);

  if (!camera.enabled) {
    return {
      cameraId: camera.id,
      seatId: seat.seatId,
      classification: "disabled",
      head,
      chest,
      reasonText: `${camera.id} is disabled`,
    };
  }

  let classification: SeatCoverageClass;
  let reasonText: string;

  if (head.visible && chest.visible) {
    classification = "clear";
    reasonText = `Both head and chest anchors visible (${head.distanceM.toFixed(1)} m)`;
  } else if (head.visible || chest.visible) {
    classification = "partial";
    const missing = head.visible ? chest : head;
    const detail =
      missing.reason === "blocked_by_obstacle"
        ? `blocked by ${missing.blockedByLabel}`
        : missing.reason.replace(/_/g, " ");
    reasonText = `${head.visible ? "Head" : "Chest"} visible; ${missing.anchor} ${detail}`;
  } else if (head.reason === "blocked_by_obstacle" || chest.reason === "blocked_by_obstacle") {
    classification = "blocked";
    const blocker = head.blockedByLabel ?? chest.blockedByLabel ?? "room obstacle";
    reasonText = `Sightlines blocked by ${blocker}`;
  } else {
    classification = "outside_view";
    const r = head.reason === "out_of_range" || chest.reason === "out_of_range"
      ? `beyond ${camera.farM.toFixed(1)} m modeled range`
      : "outside camera viewing frustum";
    reasonText = `Anchors ${r}`;
  }

  return {
    cameraId: camera.id,
    seatId: seat.seatId,
    classification,
    head,
    chest,
    reasonText,
  };
}

/**
 * Single authoritative coverage solver shared by BOTH the 2D SVG plan and 3D overlay.
 * Room total counts unique seats where AT LEAST ONE single active camera sees BOTH anchors.
 * Two cameras each seeing half still classifies as `partial`.
 */
export function evaluateRoomCoverage(
  cameras: readonly VirtualCameraConfig[],
  screen: PrivacyScreenState,
  customObstacles?: readonly OrientedBoxObstacle[],
  seatAnchors: readonly SeatAnchorSet[] = SEAT_ANCHORS,
): RoomCoverageEvaluation {
  const obstacles: OrientedBoxObstacle[] = [
    ...(customObstacles ?? STATIC_ROOM_OBSTACLES),
    screenToObstacle(screen),
  ];

  const activeCameras = cameras.filter((c) => c.enabled);
  const byCamera: Record<string, Record<string, CameraSeatCoverage>> = {};

  for (const cam of cameras) {
    const basis = computeCameraBasis(cam.yawDeg, cam.pitchDeg);
    byCamera[cam.id] = {};
    for (const seat of seatAnchors) {
      byCamera[cam.id][seat.seatId] = evaluateCameraSeat(cam, seat, obstacles, basis);
    }
  }

  const seats: Record<string, RoomSeatCoverageSummary> = {};
  let clearSeatCount = 0;
  let partialSeatCount = 0;
  let blockedSeatCount = 0;
  let outsideSeatCount = 0;
  let redundantSeatCount = 0;

  for (const seat of seatAnchors) {
    const clearCameraIds: VirtualCameraConfig["id"][] = [];
    const partialCameraIds: VirtualCameraConfig["id"][] = [];
    const blockedCameraIds: VirtualCameraConfig["id"][] = [];
    const perCamera: Record<string, CameraSeatCoverage> = {};

    for (const cam of cameras) {
      const res = byCamera[cam.id][seat.seatId];
      perCamera[cam.id] = res;
      if (!cam.enabled) continue;
      if (res.classification === "clear") clearCameraIds.push(cam.id);
      else if (res.classification === "partial") partialCameraIds.push(cam.id);
      else if (res.classification === "blocked") blockedCameraIds.push(cam.id);
    }

    let classification: SeatCoverageClass;
    if (activeCameras.length === 0) {
      classification = "disabled";
    } else if (clearCameraIds.length > 0) {
      classification = "clear";
      clearSeatCount += 1;
      if (clearCameraIds.length >= 2) redundantSeatCount += 1;
    } else if (partialCameraIds.length > 0) {
      classification = "partial";
      partialSeatCount += 1;
    } else if (blockedCameraIds.length > 0) {
      classification = "blocked";
      blockedSeatCount += 1;
    } else {
      classification = "outside_view";
      outsideSeatCount += 1;
    }

    seats[seat.seatId] = {
      seatId: seat.seatId,
      classification,
      clearCameraIds,
      partialCameraIds,
      blockedCameraIds,
      redundant: clearCameraIds.length >= 2,
      perCamera,
    };
  }

  return {
    activeCameraCount: activeCameras.length,
    clearSeatCount,
    partialSeatCount,
    blockedSeatCount,
    outsideSeatCount,
    redundantSeatCount,
    totalSeats: seatAnchors.length,
    seats,
    byCamera,
  };
}

/**
 * Computes the 4 floor-projected corner points of a camera's frustum (clipped at y = 0.02 and farM)
 * so both the 2D SVG plan and 3D viewing-volume mesh render the exact same viewing footprint.
 */
export function computeCameraFrustumCorners(
  camera: VirtualCameraConfig,
  floorY = 0.02,
): { corners: Vec3[]; floorPolygon: [number, number][] } {
  const basis = computeCameraBasis(camera.yawDeg, camera.pitchDeg);
  const tanH = Math.tan((camera.hFovDeg * 0.5) * DEG2RAD);
  const tanV = Math.tan((camera.vFovDeg * 0.5) * DEG2RAD);

  const signs: [number, number][] = [
    [-1, 1],  // top-left
    [1, 1],   // top-right
    [1, -1],  // bottom-right
    [-1, -1], // bottom-left
  ];

  const corners: Vec3[] = [];
  const floorPolygon: [number, number][] = [];

  for (const [sx, sy] of signs) {
    const dir = normalize([
      basis.forward[0] + basis.right[0] * sx * tanH + basis.up[0] * sy * tanV,
      basis.forward[1] + basis.right[1] * sx * tanH + basis.up[1] * sy * tanV,
      basis.forward[2] + basis.right[2] * sx * tanH + basis.up[2] * sy * tanV,
    ]);

    let t = camera.farM;
    if (dir[1] < -0.02) {
      const tFloor = (floorY - camera.lensPos[1]) / dir[1];
      if (tFloor > camera.nearM && tFloor < t) {
        t = tFloor;
      }
    }
    const pt: Vec3 = [
      camera.lensPos[0] + dir[0] * t,
      Math.max(floorY, camera.lensPos[1] + dir[1] * t),
      camera.lensPos[2] + dir[2] * t,
    ];
    corners.push(pt);
    floorPolygon.push([pt[0], pt[2]]);
  }

  return { corners, floorPolygon };
}
