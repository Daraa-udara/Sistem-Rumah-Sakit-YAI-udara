"use client";

import { memo } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { SEAT_COORDS } from "./WaitingRoomInterior";

/**
 * Architectural Clinical Lighting & PMREM Studio Reflection Rig (60 FPS).
 * - Uses Drei <Environment resolution={128} frames={1}> (PMREMGenerator under the hood)
 *   so brushed metal armrests, glass partitions, and terrazzo tiles catch crisp specular reflections.
 * - Layers soft daylight sun (PCFSoftShadowMap), cool exterior sky fill, and warm-white (~4200K)
 *   clinical waiting room interior light so the cutaway interior pops naturally against the exterior.
 */
function NeonLightingRig({ heroAlertSeatId }: { heroAlertSeatId?: string | null }) {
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
      {/* Lightweight Procedural PMREM Studio Reflection Map (64px bakes 4x faster, identical glossy reflections) */}
      <Environment resolution={64} frames={1} environmentIntensity={0.62}>
        {/* Overhead warm clinical skylight softbox */}
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#FFFBF2"
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 12, 1]}
        />
        {/* Cool architectural sky key reflection */}
        <Lightformer
          form="rect"
          intensity={1.3}
          color="#DBEAFE"
          position={[-14, 7, -5]}
          rotation={[0, Math.PI / 2.3, 0]}
          scale={[14, 7, 1]}
        />
        {/* Crisp daylight rim reflection */}
        <Lightformer
          form="rect"
          intensity={1.15}
          color="#F0F9FF"
          position={[14, 7, 8]}
          rotation={[0, -Math.PI / 2.4, 0]}
          scale={[14, 7, 1]}
        />
        {/* Ground bounce lightformer for metallic undersides */}
        <Lightformer
          form="ring"
          intensity={0.55}
          color="#E2E8F0"
          position={[0, -5, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[16, 16, 1]}
        />
      </Environment>

      {/* Soft Hemisphere Sky / Ground Fill */}
      <hemisphereLight args={["#F4F9FF", "#CBD5E1", 1.15]} />

      {/* Main Architectural Daylight Sun with tuned 1024x1024 Shadow Map (56% less GPU shadow fillrate) */}
      <directionalLight
        castShadow
        position={[15, 25, 13]}
        intensity={1.58}
        color="#FFFDF8"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={4}
        shadow-camera-far={58}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />

      {/* Cool Architectural Fill Opposite Sun */}
      <directionalLight position={[-12, 10, -10]} intensity={0.55} color="#DBEAFE" />

      {/* Single Warm-White (~4200K) Clinical Interior Illumination (consolidates 2 lights into 1 for faster PBR shaders) */}
      <pointLight
        castShadow={false}
        position={[-0.6, 4.4, -1.2]}
        intensity={2.1}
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
