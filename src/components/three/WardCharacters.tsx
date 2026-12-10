"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";
import type { DispatchAnimation, SeatState } from "@/lib/types";

const JACKET_COLORS = ["#1D4ED8", "#0E7490", "#4338CA", "#047857", "#334155", "#6D28D9", "#0F766E", "#1E40AF"];
const SKIN_TONES = ["#E8BE9E", "#D9A47D", "#C48A64", "#F0CAAE"];

/** Articulated 3D Seated Patient that physically reflects live clinical posture (Safe, Sleeping, Pain Clutch, Syncope Slump). */
function SeatedPatient({ seat, idx }: { seat: SeatState; idx: number }) {
  const upperRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  const coords = SEAT_COORDS[seat.id];
  const shirtColor = JACKET_COLORS[idx % JACKET_COLORS.length];
  const skinColor = SKIN_TONES[idx % SKIN_TONES.length];
  const meta = getStatusMeta(seat.status);

  useFrame((state, delta) => {
    if (!upperRef.current || !headRef.current || !leftArmRef.current || !rightArmRef.current) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.1);

    let targetTorsoRoll = 0;
    let targetTorsoPitch = 0;
    let targetHeadRoll = 0;
    let targetHeadPitch = 0;
    let targetArmLift = 0;
    let targetArmInward = 0;

    if (seat.status === "CRITICAL_FAINT") {
      // Dramatic syncope lateral collapse (>35 deg slump)
      targetTorsoRoll = 0.56;
      targetTorsoPitch = 0.28;
      targetHeadRoll = 0.42;
      targetHeadPitch = 0.35;
      targetArmLift = -0.15;
    } else if (seat.status === "PAIN_DISTRESS") {
      // Hunched forward clutching chest with subtle tremor
      const tremor = Math.sin(t * 14) * 0.03;
      targetTorsoPitch = 0.34 + tremor;
      targetHeadPitch = 0.22;
      targetArmLift = 0.92;
      targetArmInward = 0.65;
    } else if (seat.status === "SLEEPING_WARNING") {
      // Upright torso, head nodded gently forward
      targetTorsoPitch = 0.06;
      targetHeadPitch = 0.38 + Math.sin(t * 1.4) * 0.04;
    } else if (seat.postureContext === "LOOKING_DOWN_PHONE") {
      // Consciously looking down at smartphone (upright torso)
      targetHeadPitch = 0.32;
      targetArmLift = 0.55;
      targetArmInward = 0.32;
    } else {
      // Calm breathing & micro gaze scan
      targetHeadPitch = Math.sin(t * 0.9 + idx) * 0.04;
      targetTorsoPitch = Math.sin(t * 1.6 + idx) * 0.015;
    }

    upperRef.current.rotation.z = THREE.MathUtils.damp(upperRef.current.rotation.z, targetTorsoRoll, 5, dt);
    upperRef.current.rotation.x = THREE.MathUtils.damp(upperRef.current.rotation.x, targetTorsoPitch, 5, dt);
    headRef.current.rotation.z = THREE.MathUtils.damp(headRef.current.rotation.z, targetHeadRoll, 5, dt);
    headRef.current.rotation.x = THREE.MathUtils.damp(headRef.current.rotation.x, targetHeadPitch, 5, dt);

    leftArmRef.current.rotation.x = THREE.MathUtils.damp(leftArmRef.current.rotation.x, -targetArmLift, 6, dt);
    leftArmRef.current.rotation.z = THREE.MathUtils.damp(leftArmRef.current.rotation.z, -targetArmInward, 6, dt);
    rightArmRef.current.rotation.x = THREE.MathUtils.damp(rightArmRef.current.rotation.x, -targetArmLift, 6, dt);
    rightArmRef.current.rotation.z = THREE.MathUtils.damp(rightArmRef.current.rotation.z, targetArmInward, 6, dt);
  });

  if (!coords || seat.status === "EMPTY") return null;

  return (
    <group position={[coords[0], 0, coords[1]]}>
      {/* Seated Lower Body (Hips, Thighs, Shins, Shoes grounded at y=0) */}
      <mesh position={[0, 0.52, 0.02]}>
        <boxGeometry args={[0.34, 0.13, 0.26]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>
      {[-0.1, 0.1].map((lx, i) => (
        <group key={i}>
          <mesh position={[lx, 0.52, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.068, 0.058, 0.36, 8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.27, 0.37]}>
            <cylinderGeometry args={[0.055, 0.045, 0.42, 8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.04, 0.43]}>
            <boxGeometry args={[0.1, 0.07, 0.2]} />
            <meshStandardMaterial color="#0F172A" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Articulated Upper Torso + Head + Arms */}
      <group ref={upperRef} position={[0, 0.56, -0.02]}>
        <mesh position={[0, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.175, 0.14, 0.5, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>
        {/* Subtle neon biometric telemetry chest badge */}
        <mesh position={[0, 0.32, 0.165]}>
          <boxGeometry args={[0.12, 0.035, 0.02]} />
          <meshBasicMaterial color={meta.hex} toneMapped={false} />
        </mesh>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.22, 0.44, 0.02]}>
          <mesh position={[0, -0.18, 0.04]} rotation={[0.25, 0, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.36, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.36, 0.1]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.22, 0.44, 0.02]}>
          <mesh position={[0, -0.18, 0.04]} rotation={[0.25, 0, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.36, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.36, 0.1]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Articulated Head */}
        <group ref={headRef} position={[0, 0.55, 0.01]}>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.05, 0.058, 0.09, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.17, 0.01]} castShadow>
            <sphereGeometry args={[0.115, 12, 10]} />
            <meshStandardMaterial color={skinColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.21, -0.02]}>
            <sphereGeometry args={[0.118, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#18181B" roughness={0.75} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Standing Frontdesk Triage Nurse behind the Neon Console */
function FrontdeskNurse() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.16;
    }
  });
  return (
    <group
      ref={ref}
      position={[FRONTDESK_STATION.nurseX, 0, FRONTDESK_STATION.nurseZ]}
    >
      {/* Legs */}
      <mesh position={[-0.09, 0.44, 0]}>
        <cylinderGeometry args={[0.058, 0.048, 0.88, 8]} />
        <meshStandardMaterial color="#0F2A4A" roughness={0.6} />
      </mesh>
      <mesh position={[0.09, 0.44, 0]}>
        <cylinderGeometry args={[0.058, 0.048, 0.88, 8]} />
        <meshStandardMaterial color="#0F2A4A" roughness={0.6} />
      </mesh>
      {/* Clinical Scrubs Tunic + Glowing Cyan Collar */}
      <mesh position={[0, 1.15, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.145, 0.56, 10]} />
        <meshStandardMaterial color="#E0F7FF" roughness={0.42} />
      </mesh>
      <mesh position={[0, 1.24, 0.16]}>
        <boxGeometry args={[0.12, 0.04, 0.02]} />
        <meshBasicMaterial color="#00F0FF" toneMapped={false} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.56, 0]}>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.6, -0.02]}>
        <sphereGeometry args={[0.114, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#18181B" roughness={0.75} />
      </mesh>
    </group>
  );
}

/** Animated 3D Rapid-Response Nurse gliding along a glowing neon path from Frontdesk -> Seat -> Doctor Door */
function DispatchedNurseRunner({ dispatch }: { dispatch: DispatchAnimation }) {
  const runnerRef = useRef<THREE.Group>(null);
  const coords = SEAT_COORDS[dispatch.seatId] ?? SEAT_COORDS.A4;

  const color =
    dispatch.kind === "code_blue"
      ? "#FF0055"
      : dispatch.kind === "pain"
        ? "#FF5E00"
        : dispatch.kind === "sleep_check"
          ? "#FFB800"
          : "#B537F2";

  const waypoints = useMemo<[number, number, number][]>(() => {
    const start: [number, number, number] = [FRONTDESK_STATION.x + 1.4, 0.04, FRONTDESK_STATION.z + 0.85];
    const aisleMid: [number, number, number] = [0, 0.04, -3.2];
    const seatRow: [number, number, number] = [0, 0.04, coords[1]];
    const seatFront: [number, number, number] = [coords[0], 0.04, coords[1] + 0.85];
    const doctorEntry: [number, number, number] = [DOCTOR_DOOR.x, 0.04, DOCTOR_DOOR.z + 0.85];
    return dispatch.kind === "sleep_check"
      ? [start, aisleMid, seatRow, seatFront]
      : [start, aisleMid, seatRow, seatFront, seatRow, [0, 0.04, -3.55], doctorEntry];
  }, [coords, dispatch.kind]);

  useFrame(() => {
    if (!runnerRef.current) return;
    const elapsedSec = (Date.now() - dispatch.startedAt) / 1000;
    const totalDur = 9.0;
    const progress = (elapsedSec % totalDur) / totalDur;
    const segCount = waypoints.length - 1;
    const scaled = progress * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const a = waypoints[idx];
    const b = waypoints[idx + 1];

    const x = THREE.MathUtils.lerp(a[0], b[0], localT);
    const z = THREE.MathUtils.lerp(a[2], b[2], localT);
    runnerRef.current.position.set(x, 0, z);
    runnerRef.current.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
  });

  return (
    <group>
      <Line points={waypoints} color={color} lineWidth={3} transparent opacity={0.9} />
      <group ref={runnerRef}>
        {/* Ground Neon Pulse Ring under rushing nurse */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
          <ringGeometry args={[0.28, 0.42, 24]} />
          <meshBasicMaterial color={color} transparent opacity={0.85} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {/* Rapid-Response Nurse Figure */}
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.11, 0.1, 0.86, 8]} />
          <meshStandardMaterial color="#112442" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.12, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.14, 0.56, 10]} />
          <meshStandardMaterial
            color="#FFFFFF"
            emissive={color}
            emissiveIntensity={0.35}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[0, 1.54, 0]}>
          <sphereGeometry args={[0.11, 10, 8]} />
          <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
        </mesh>
      </group>
    </group>
  );
}

export default function WardCharacters() {
  const seats = useWardStore((s) => s.seats);
  const activeDispatches = useWardStore((s) => s.activeDispatches);

  // Keep only recent nurse dispatches alive on the 3D floor (last 18s)
  const now = Date.now();
  const visibleDispatches = activeDispatches.filter((d) => now - d.startedAt < 18_000);

  return (
    <group>
      <FrontdeskNurse />
      {seats.map((seat, idx) => (
        <SeatedPatient key={seat.id} seat={seat} idx={idx} />
      ))}
      {visibleDispatches.map((d) => (
        <DispatchedNurseRunner key={d.id} dispatch={d} />
      ))}
    </group>
  );
}
