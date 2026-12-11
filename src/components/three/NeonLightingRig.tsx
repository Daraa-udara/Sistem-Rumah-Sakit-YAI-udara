"use client";

import { memo } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { SEAT_COORDS } from "./WaitingRoomInterior";

/**
 * High-FPS Bright Daylight Clinical Hospital Lighting Rig.
 * Uses a lightweight 64px procedural Environment + 1024px focused directional shadow map
 * and at most 1 dynamic alert pointLight for smooth 60 FPS on integrated GPUs.
 */
function NeonLightingRig() {
  // Narrow selector: only re-renders if the top active alert seat ID or status changes
  const topAlertKey = useWardStore((s) => {
    const top =
      s.seats.find((seat) => seat.status === "CRITICAL_FAINT") ??
      s.seats.find((seat) => isAlertStatus(seat.status));
    return top ? `${top.id}:${top.status}` : "";
  });

  const [alertSeatId, alertStatus] = topAlertKey ? topAlertKey.split(":") : ["", ""];
  const coords = alertSeatId ? SEAT_COORDS[alertSeatId] : undefined;
  const alertHex = alertStatus
    ? getStatusMeta(alertStatus as Parameters<typeof getStatusMeta>[0]).hex
    : null;

  return (
    <>
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#FFFFFF"
          position={[0, 11, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#E0F2FE"
          position={[-13, 6, -4]}
          rotation={[0, Math.PI / 2.3, 0]}
          scale={[14, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.0}
          color="#F0FDF4"
          position={[13, 6, 6]}
          rotation={[0, -Math.PI / 2.4, 0]}
          scale={[12, 6, 1]}
        />
      </Environment>

      <hemisphereLight args={["#FFFFFF", "#CBD5E1", 1.45]} />

      <directionalLight
        castShadow
        position={[16, 26, 14]}
        intensity={1.7}
        color="#FFFDF7"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={4}
        shadow-camera-far={62}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />

      <directionalLight position={[-12, 10, -9]} intensity={0.65} color="#E0F2FE" />

      {/* Single Dynamic Accent Light Above Highest-Priority Distressed Seat */}
      {coords && alertHex && (
        <pointLight
          castShadow={false}
          position={[coords[0], 1.75, coords[1]]}
          intensity={alertStatus === "CRITICAL_FAINT" ? 2.2 : 1.3}
          distance={5.5}
          decay={2}
          color={alertHex}
        />
      )}
    </>
  );
}

export default memo(NeonLightingRig);
