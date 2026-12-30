"use client";

import { memo, useMemo } from "react";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import {
  computeCameraFrustumCorners,
  type SeatCoverageClass,
} from "@/lib/guardian/geometry";
import { SEAT_ANCHORS } from "@/lib/guardian/roomMetadata";

const NOOP_RAYCAST = () => null;

function markerHexForClass(cls: SeatCoverageClass): string {
  switch (cls) {
    case "clear":
      return "#0D9488";
    case "partial":
      return "#D97706";
    case "blocked":
      return "#E11D48";
    default:
      return "#94A3B8";
  }
}

/**
 * Lightweight passive 3D Coverage Planner layer rendered INSIDE the existing
 * HospitalDiorama Canvas (ZERO second WebGL context!).
 *
 * - Draws selected virtual camera frustum edges & subtle floor outline
 * - Draws crisp sightlines from selected camera lens to focused seat head/chest anchors,
 *   stopping at the exact first obstacle hit with a crimson hit marker
 * - Draws the movable 3D privacy screen obstacle
 * - Draws lightweight ceiling lens markers when cutaway hides the ceiling (zero duplicate domes!)
 * - All meshes are strictly click-through (`raycast={() => null}`) so orbit and seat picking stay untouched
 */
function Guardian3DOverlay({ roofOpen }: { roofOpen: boolean }) {
  const show3DOverlay = useGuardianStore((s) => s.show3DOverlay);
  const selectedCameraId = useGuardianStore((s) => s.selectedCameraId);
  const focusedSeatId = useGuardianStore((s) => s.focusedSeatId);
  const cameras = useGuardianStore((s) => s.cameras);
  const screen = useGuardianStore((s) => s.screen);
  const coverage = useGuardianStore((s) => s.coverage);
  const recommendation = useGuardianStore((s) => s.recommendation);
  const previewing = useGuardianStore((s) => s.previewingRecommendation);

  const activeCameras =
    previewing && recommendation?.found ? recommendation.candidateCameras : cameras;
  const activeCoverage =
    previewing && recommendation?.found ? recommendation.candidateEvaluation : coverage;

  const selectedCam = useMemo(
    () => activeCameras.find((c) => c.id === selectedCameraId) ?? activeCameras[0],
    [activeCameras, selectedCameraId],
  );

  const frustum = useMemo(() => {
    if (!show3DOverlay || !selectedCam || !selectedCam.enabled) return null;
    const { corners } = computeCameraFrustumCorners(selectedCam, 0.03);
    const floorLoop: [number, number, number][] = [
      [corners[0][0], 0.035, corners[0][2]],
      [corners[1][0], 0.035, corners[1][2]],
      [corners[2][0], 0.035, corners[2][2]],
      [corners[3][0], 0.035, corners[3][2]],
      [corners[0][0], 0.035, corners[0][2]],
    ];
    return { corners, floorLoop };
  }, [show3DOverlay, selectedCam]);

  if (!show3DOverlay) return null;

  const focusedCamResult = selectedCam
    ? activeCoverage.byCamera[selectedCam.id]?.[focusedSeatId]
    : undefined;

  return (
    <group name="guardian-coverage-3d-overlay">
      {/* 1. Movable Clinical Privacy Screen (exact dimensions matching geometry.ts OBB) */}
      {screen.enabled && (
        <group
          position={[screen.x, 0, screen.z]}
          rotation={[0, (screen.yawDeg * Math.PI) / 180, 0]}
        >
          {/* Matte slate-sage fabric privacy panel */}
          <mesh
            position={[0, screen.heightM / 2 + 0.08, 0]}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[screen.widthM, screen.heightM - 0.16, screen.depthM]} />
            <meshLambertMaterial color="#64748B" />
          </mesh>
          {/* Dark brushed frame top/bottom rails */}
          <mesh position={[0, screen.heightM - 0.02, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[screen.widthM + 0.04, 0.05, screen.depthM + 0.03]} />
            <meshLambertMaterial color="#1E293B" />
          </mesh>
          <mesh position={[0, 0.06, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[screen.widthM + 0.04, 0.08, 0.36]} />
            <meshLambertMaterial color="#334155" />
          </mesh>
        </group>
      )}

      {/* 2. Selected Virtual Camera Viewing Volume & Floor Outline */}
      {selectedCam && selectedCam.enabled && frustum && (
        <group>
          <Line
            points={frustum.floorLoop}
            color={previewing ? "#0284C7" : "#0D9488"}
            lineWidth={2}
            transparent
            opacity={0.78}
          />
          {frustum.corners.map((corner, idx) => (
            <Line
              key={`frustum-edge-${idx}`}
              points={[selectedCam.lensPos, corner]}
              color={previewing ? "#0284C7" : "#0D9488"}
              lineWidth={1.2}
              transparent
              opacity={0.42}
            />
          ))}
        </group>
      )}

      {/* 3. Crisp Sightlines to Focused Seat Anchors (Stopping at Exact First Hit!) */}
      {selectedCam && selectedCam.enabled && focusedCamResult && (
        <group>
          {[focusedCamResult.head, focusedCamResult.chest].map((ray) => {
            const endPt = ray.hitPoint ?? ray.target;
            const color = ray.visible
              ? "#0D9488"
              : ray.reason === "blocked_by_obstacle"
                ? "#E11D48"
                : "#94A3B8";
            return (
              <group key={ray.anchor}>
                <Line
                  points={[selectedCam.lensPos, endPt]}
                  color={color}
                  lineWidth={ray.anchor === "head" ? 2.8 : 2.0}
                  dashed={!ray.visible}
                  dashSize={0.18}
                  gapSize={0.1}
                />
                {/* Anchor or Exact Obstacle Hit Marker */}
                <mesh position={endPt} raycast={NOOP_RAYCAST}>
                  <sphereGeometry args={[ray.hitPoint ? 0.095 : 0.06, 12, 10]} />
                  <meshBasicMaterial color={color} />
                </mesh>
                {ray.hitPoint && (
                  <mesh position={ray.hitPoint} raycast={NOOP_RAYCAST}>
                    <ringGeometry args={[0.12, 0.17, 18]} />
                    <meshBasicMaterial color="#E11D48" side={THREE.DoubleSide} />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* 4. Planner Classification Floor Rings (Click-Through, Separated from Clinical Badges) */}
      {SEAT_ANCHORS.map((seat) => {
        const cls = activeCoverage.seats[seat.seatId]?.classification ?? "outside_view";
        const color = markerHexForClass(cls);
        const isFocused = seat.seatId === focusedSeatId;
        return (
          <mesh
            key={`planner-ring-${seat.seatId}`}
            position={[seat.seatPos[0], 0.042, seat.seatPos[1]]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NOOP_RAYCAST}
          >
            <ringGeometry
              args={[
                isFocused ? 0.78 : 0.72,
                isFocused ? 0.89 : 0.8,
                24,
                1,
                0,
                cls === "partial" ? Math.PI : Math.PI * 2,
              ]}
            />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={cls === "outside_view" || cls === "disabled" ? 0.35 : 0.88}
              depthWrite={false}
            />
          </mesh>
        );
      })}

      {/* 5. Lightweight Lens Markers ONLY when Cutaway hides the ceiling (zero duplicate domes!) */}
      {roofOpen &&
        activeCameras.map((cam) => {
          const isSelected = cam.id === selectedCameraId;
          return (
            <group key={`lens-marker-${cam.id}`} position={cam.lensPos}>
              <mesh raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[isSelected ? 0.13 : 0.095, 12, 10]} />
                <meshBasicMaterial
                  color={!cam.enabled ? "#94A3B8" : isSelected ? "#0284C7" : "#0F172A"}
                />
              </mesh>
              {isSelected && cam.enabled && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
                  <ringGeometry args={[0.17, 0.23, 20]} />
                  <meshBasicMaterial color="#0284C7" side={THREE.DoubleSide} />
                </mesh>
              )}
            </group>
          );
        })}
    </group>
  );
}

export default memo(Guardian3DOverlay);
