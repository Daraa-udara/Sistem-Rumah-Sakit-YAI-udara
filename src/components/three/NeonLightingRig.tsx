"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";

/**
 * High-Intensity Futuristic Neon MedTech Lighting Rig.
 * Zero external HDRI network fetches; uses procedural neon Lightformers plus
 * dynamic status-colored pointLights that cast real colored reflections onto the dark floor.
 */
export default function NeonLightingRig() {
  const seats = useWardStore((s) => s.seats);
  const alertSeats = seats.filter((s) => isAlertStatus(s.status)).slice(0, 3);

  return (
    <>
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#00F0FF"
          position={[0, 11, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[16, 10, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.3}
          color="#B537F2"
          position={[-13, 6, -4]}
          rotation={[0, Math.PI / 2.3, 0]}
          scale={[14, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#00FF9D"
          position={[13, 6, 6]}
          rotation={[0, -Math.PI / 2.4, 0]}
          scale={[12, 6, 1]}
        />
        <Lightformer
          form="ring"
          intensity={0.5}
          color="#0C213E"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={18}
        />
      </Environment>

      <hemisphereLight args={["#1A3A63", "#040812", 0.9]} />

      <directionalLight
        castShadow
        position={[12, 20, 12]}
        intensity={1.2}
        color="#B8ECFF"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
        shadow-camera-near={2}
        shadow-camera-far={44}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />

      <directionalLight position={[-12, 9, -9]} intensity={0.55} color="#A66CFF" />

      {/* Frontdesk Neon Cyan Pool */}
      <pointLight
        castShadow={false}
        position={[FRONTDESK_STATION.x, 2.5, FRONTDESK_STATION.z + 0.5]}
        intensity={3.2}
        distance={9}
        decay={2}
        color="#00F0FF"
      />

      {/* Emergency / Doctor Room Entrance Hyper Crimson Beacon Light */}
      <pointLight
        castShadow={false}
        position={[DOCTOR_DOOR.x, 2.7, DOCTOR_DOOR.z + 0.9]}
        intensity={3.6}
        distance={9.5}
        decay={2}
        color="#FF0055"
      />

      {/* Central Aisle Electric Violet Rim */}
      <pointLight
        castShadow={false}
        position={[0, 3.2, 0.2]}
        intensity={2.4}
        distance={13}
        decay={2}
        color="#B537F2"
      />

      {/* Dynamic Emissive Status Point Lights Illuminating Distressed Waiting Seats */}
      {alertSeats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const meta = getStatusMeta(seat.status);
        return (
          <pointLight
            key={`alert-light-${seat.id}`}
            castShadow={false}
            position={[coords[0], 1.65, coords[1]]}
            intensity={seat.status === "CRITICAL_FAINT" ? 5.2 : 3.4}
            distance={6.2}
            decay={2}
            color={meta.hex}
          />
        );
      })}
    </>
  );
}
