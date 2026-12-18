"use client";

import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { SEAT_COORDS } from "./WaitingRoomInterior";

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Lightweight 60 FPS Architectural Daylight Clinical Lighting Rig.
 * - Zero PMREM IBL cube-map overhead (massive fragment-shader win on integrated laptop GPUs).
 * - Crisp daylight hemisphere + single 512x512 BasicShadowMap sun + cool fill + warm interior fill.
 */
function NeonLightingRig({
  heroAlertSeatId,
  scrollProgressRef,
}: {
  heroAlertSeatId?: string | null;
  scrollProgressRef?: React.MutableRefObject<number>;
}) {
  const interiorLightRef = useRef<THREE.PointLight>(null);

  // Subtle deterministic +15% warm interior fill boost upon crossing inside the waiting room
  useFrame(() => {
    const light = interiorLightRef.current;
    if (!light) return;
    const p = scrollProgressRef ? scrollProgressRef.current : 0;
    const insideBoost = p > 0.001 ? smoothstep(0.24, 0.34, p) * 0.42 : 0;
    light.intensity = 2.15 + insideBoost;
  });
  // Narrow selector: only re-renders if the top active alert seat ID or status changes
  const topAlertKey = useWardStore((s) => {
    const top =
      s.seats.find((seat) => seat.status === "CRITICAL_FAINT") ??
      s.seats.find((seat) => isAlertStatus(seat.status));
    return top ? `${top.id}:${top.status}` : "";
  });

  const [storeSeatId, storeStatus] = topAlertKey ? topAlertKey.split(":") : ["", ""];
  const activeSeatId = heroAlertSeatId || storeSeatId;
  const activeStatus = heroAlertSeatId ? "CRITICAL_FAINT" : storeStatus;
  const coords = activeSeatId ? SEAT_COORDS[activeSeatId] : undefined;
  const alertHex = activeStatus
    ? getStatusMeta(activeStatus as Parameters<typeof getStatusMeta>[0]).hex
    : null;

  return (
    <>
      {/* Bright Daylight Hemisphere Sky / Ground Fill */}
      <hemisphereLight args={["#F8FBFF", "#CBD5E1", 1.38]} />

      {/* Main Architectural Daylight Sun with lightweight 512x512 baked shadow map */}
      <directionalLight
        castShadow
        position={[15, 25, 13]}
        intensity={1.62}
        color="#FFFDF8"
        shadow-mapSize={[512, 512]}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={15}
        shadow-camera-bottom={-15}
        shadow-camera-near={4}
        shadow-camera-far={54}
        shadow-bias={-0.0008}
      />

      {/* Cool Architectural Fill Opposite Sun */}
      <directionalLight position={[-12, 10, -10]} intensity={0.62} color="#DBEAFE" />

      {/* Single Warm-White (~4200K) Clinical Interior Illumination (boosts +15% upon crossing inside) */}
      <pointLight
        ref={interiorLightRef}
        castShadow={false}
        position={[-0.6, 4.4, -1.2]}
        intensity={2.15}
        distance={16}
        decay={1.8}
        color="#FFF4E2"
      />

      {/* Single Dynamic Clinical Alert Accent Light Above Active Distressed Seat */}
      {coords && alertHex && (
        <pointLight
          castShadow={false}
          position={[coords[0], 1.75, coords[1]]}
          intensity={activeStatus === "CRITICAL_FAINT" ? 2.4 : 1.1}
          distance={5.2}
          decay={2}
          color={alertHex}
        />
      )}
    </>
  );
}

export default memo(NeonLightingRig);
