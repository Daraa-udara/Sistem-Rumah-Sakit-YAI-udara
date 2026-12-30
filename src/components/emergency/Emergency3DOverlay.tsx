"use client";

import { memo, useMemo } from "react";
import * as THREE from "three";
import { Line } from "@react-three/drei";
import {
  EMERGENCY_SEAT_COORDS,
  computeEmergencyNurseRoute,
} from "@/lib/emergency/routes";
import {
  selectActiveEmergencyContext,
  useEmergencyStore,
} from "@/lib/emergency/useEmergencyStore";

const NOOP_RAYCAST = () => null;

/**
 * Passive, lightweight 3D Emergency Command visual layer rendered INSIDE the
 * existing `HospitalDiorama` <Canvas> (ZERO second WebGL context, ZERO landing tour impact).
 *
 * - Draws a restrained, steady floor ring around focused and secondary Code Blue seats
 * - Draws modeled nurse routes from `computeEmergencyNurseRoute` (dashed sky preview on
 *   explicit pre-dispatch request; solid violet outbound route after confirmed dispatch,
 *   plus optional return leg toward Doctor Bay)
 * - Strictly click-through (`raycast={() => null}`) so OrbitControls & seat picking stay untouched
 */
function Emergency3DOverlay() {
  const live = useEmergencyStore((s) => s.live);
  const demo = useEmergencyStore((s) => s.demo);
  const routePreviewSeatId = useEmergencyStore((s) => s.routePreviewSeatId);
  const showReturnLeg = useEmergencyStore((s) => s.showReturnLeg);

  const ctx = useMemo(
    () =>
      selectActiveEmergencyContext({
        live,
        demo,
        routePreviewSeatId,
        showReturnLeg,
        cameraCommand: null,
        savedCameraView: null,
        userOverrodeCamera: false,
        isActiveWardOwner: true,
        clockTick: 0,
      }),
    [live, demo, routePreviewSeatId, showReturnLeg],
  );

  const active = demo.active || live.viewMode === "expanded";

  const ringGeos = useMemo(
    () => ({
      primaryRing: new THREE.RingGeometry(0.84, 1.0, 32),
      secondaryRing: new THREE.RingGeometry(0.76, 0.86, 24),
    }),
    [],
  );

  if (!active) return null;

  const focusedSeatId = ctx.focusedEpisode?.seatId ?? null;

  // Build route polylines cleanly (supporting all seats A1–B4, distinguishing focused vs secondary)
  const routeItems: {
    seatId: string;
    isFocused: boolean;
    isPreview: boolean;
    outbound: [number, number, number][];
    ret: [number, number, number][];
  }[] = [];

  for (const ep of ctx.episodes) {
    if (ep.phase === "dispatched") {
      const r = computeEmergencyNurseRoute(ep.seatId);
      if (r) {
        routeItems.push({
          seatId: ep.seatId,
          isFocused: ep.seatId === focusedSeatId,
          isPreview: false,
          outbound: r.outboundPoints.map((p) => [p[0], 0.055, p[2]]),
          ret: r.returnPoints.map((p) => [p[0], 0.05, p[2]]),
        });
      }
    }
  }

  if (routePreviewSeatId && !routeItems.some((item) => item.seatId === routePreviewSeatId)) {
    const r = computeEmergencyNurseRoute(routePreviewSeatId);
    if (r) {
      routeItems.push({
        seatId: routePreviewSeatId,
        isFocused: routePreviewSeatId === focusedSeatId,
        isPreview: true,
        outbound: r.outboundPoints.map((p) => [p[0], 0.055, p[2]]),
        ret: r.returnPoints.map((p) => [p[0], 0.05, p[2]]),
      });
    }
  }

  return (
    <group name="emergency-command-3d-overlay">
      {/* Restrained steady floor rings for active critical & dispatched seats */}
      {ctx.episodes.map((ep) => {
        if (ep.phase !== "critical_active" && ep.phase !== "dispatched") return null;
        const coords = EMERGENCY_SEAT_COORDS[ep.seatId];
        if (!coords) return null;
        const isFocused = ep.seatId === focusedSeatId;
        const color = ep.phase === "critical_active" ? "#E11D48" : "#7C3AED";
        return (
          <mesh
            key={`em-ring-${ep.episodeToken}`}
            position={[coords[0], 0.044, coords[1]]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={isFocused ? ringGeos.primaryRing : ringGeos.secondaryRing}
            raycast={NOOP_RAYCAST}
          >
            <meshBasicMaterial
              color={color}
              transparent
              opacity={isFocused ? 0.92 : 0.55}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        );
      })}

      {/* Modeled Nurse Routes (outbound + optional Doctor Bay return leg) */}
      {routeItems.map((item) => (
        <group key={`em-route-${item.seatId}`}>
          <Line
            points={item.outbound}
            color={item.isPreview ? "#0284C7" : item.isFocused ? "#7C3AED" : "#64748B"}
            lineWidth={item.isFocused ? 3.5 : 2}
            dashed={item.isPreview}
            dashSize={0.28}
            gapSize={0.18}
          />
          {showReturnLeg && (
            <Line
              points={item.ret}
              color={item.isFocused ? "#E11D48" : "#94A3B8"}
              lineWidth={item.isFocused ? 2.2 : 1.5}
              dashed
              dashSize={0.22}
              gapSize={0.18}
            />
          )}
        </group>
      ))}
    </group>
  );
}

export default memo(Emergency3DOverlay);
