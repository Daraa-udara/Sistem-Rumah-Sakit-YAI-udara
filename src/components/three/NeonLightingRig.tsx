"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";

/**
 * Bright Daylight Clinical Hospital Lighting Rig.
 * Zero external HDRI network fetches; uses soft studio daylight Lightformers
 * and gentle status accents for clear architectural visibility.
 */
export default function NeonLightingRig() {
  const seats = useWardStore((s) => s.seats);
  const alertSeats = seats.filter((s) => isAlertStatus(s.status)).slice(0, 3);

  return (
    <>
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#FFFFFF"
          position={[0, 11, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#E0F2FE"
          position={[-13, 6, -4]}
          rotation={[0, Math.PI / 2.3, 0]}
          scale={[14, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#F0FDF4"
          position={[13, 6, 6]}
          rotation={[0, -Math.PI / 2.4, 0]}
          scale={[12, 6, 1]}
        />
        <Lightformer
          form="ring"
          intensity={0.7}
          color="#F1F5F9"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={18}
        />
      </Environment>

      <hemisphereLight args={["#FFFFFF", "#CBD5E1", 1.35]} />

      <directionalLight
        castShadow
        position={[12, 20, 12]}
        intensity={1.65}
        color="#FFFDF9"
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

      <directionalLight position={[-12, 10, -9]} intensity={0.7} color="#E0F2FE" />

      {/* Gentle Frontdesk Overhead Light */}
      <pointLight
        castShadow={false}
        position={[FRONTDESK_STATION.x, 2.8, FRONTDESK_STATION.z + 0.5]}
        intensity={1.2}
        distance={9}
        decay={2}
        color="#E0F2FE"
      />

      {/* Emergency / Doctor Room Entrance Indicator Light */}
      <pointLight
        castShadow={false}
        position={[DOCTOR_DOOR.x, 2.8, DOCTOR_DOOR.z + 0.9]}
        intensity={1.4}
        distance={8}
        decay={2}
        color="#FFE4E6"
      />

      {/* Subtle Status Accent Lights Above Distressed Waiting Seats */}
      {alertSeats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const meta = getStatusMeta(seat.status);
        return (
          <pointLight
            key={`alert-light-${seat.id}`}
            castShadow={false}
            position={[coords[0], 1.7, coords[1]]}
            intensity={seat.status === "CRITICAL_FAINT" ? 2.2 : 1.3}
            distance={5.2}
            decay={2}
            color={meta.hex}
          />
        );
      })}
    </>
  );
}
