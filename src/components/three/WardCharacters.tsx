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

/**
 * Articulated 3D Seated Patient with seamless shoulder caps, forearms,
 * and zero-clipping clinical posture transitions (Safe, Sleeping, Pain Clutch, Syncope Slump).
 */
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
    let targetLeftArmPitch = 0.18;
    let targetRightArmPitch = 0.18;
    let targetLeftArmRoll = 0;
    let targetRightArmRoll = 0;

    if (seat.status === "CRITICAL_FAINT") {
      // Clear forward-lateral syncope collapse tuned to stay cleanly inside armrests (zero mesh clipping)
      targetTorsoRoll = 0.34;
      targetTorsoPitch = 0.32;
      targetHeadRoll = 0.38;
      targetHeadPitch = 0.36;
      targetLeftArmPitch = 0.36;
      targetRightArmPitch = 0.24;
      targetLeftArmRoll = 0.16;
      targetRightArmRoll = -0.14;
    } else if (seat.status === "PAIN_DISTRESS") {
      // Hunched forward clutching chest with subtle tremor
      const tremor = Math.sin(t * 14) * 0.025;
      targetTorsoPitch = 0.28 + tremor;
      targetHeadPitch = 0.2;
      targetLeftArmPitch = 0.85;
      targetRightArmPitch = 0.85;
      targetLeftArmRoll = 0.52;
      targetRightArmRoll = -0.52;
    } else if (seat.status === "SLEEPING_WARNING") {
      // Upright torso, head nodded gently forward
      targetTorsoPitch = 0.05;
      targetHeadPitch = 0.36 + Math.sin(t * 1.4) * 0.035;
      targetLeftArmPitch = 0.3;
      targetRightArmPitch = 0.3;
      targetLeftArmRoll = 0.12;
      targetRightArmRoll = -0.12;
    } else if (seat.postureContext === "LOOKING_DOWN_PHONE") {
      // Consciously looking down at smartphone (hands raised in lap)
      targetHeadPitch = 0.28;
      targetLeftArmPitch = 0.62;
      targetRightArmPitch = 0.62;
      targetLeftArmRoll = 0.26;
      targetRightArmRoll = -0.26;
    } else {
      // Calm breathing & natural seated rest
      targetHeadPitch = Math.sin(t * 0.9 + idx) * 0.035;
      targetTorsoPitch = Math.sin(t * 1.6 + idx) * 0.014;
      targetLeftArmPitch = 0.24;
      targetRightArmPitch = 0.24;
      targetLeftArmRoll = 0.06;
      targetRightArmRoll = -0.06;
    }

    upperRef.current.rotation.z = THREE.MathUtils.damp(upperRef.current.rotation.z, targetTorsoRoll, 5, dt);
    upperRef.current.rotation.x = THREE.MathUtils.damp(upperRef.current.rotation.x, targetTorsoPitch, 5, dt);
    headRef.current.rotation.z = THREE.MathUtils.damp(headRef.current.rotation.z, targetHeadRoll, 5, dt);
    headRef.current.rotation.x = THREE.MathUtils.damp(headRef.current.rotation.x, targetHeadPitch, 5, dt);

    leftArmRef.current.rotation.x = THREE.MathUtils.damp(leftArmRef.current.rotation.x, -targetLeftArmPitch, 6, dt);
    leftArmRef.current.rotation.z = THREE.MathUtils.damp(leftArmRef.current.rotation.z, targetLeftArmRoll, 6, dt);
    rightArmRef.current.rotation.x = THREE.MathUtils.damp(rightArmRef.current.rotation.x, -targetRightArmPitch, 6, dt);
    rightArmRef.current.rotation.z = THREE.MathUtils.damp(rightArmRef.current.rotation.z, targetRightArmRoll, 6, dt);
  });

  if (!coords || seat.status === "EMPTY") return null;

  return (
    <group position={[coords[0], 0, coords[1]]}>
      {/* Seated Lower Body (Grounded neatly on cushion at y = 0.52 and floor at y = 0) */}
      <mesh position={[0, 0.54, 0.02]}>
        <boxGeometry args={[0.34, 0.12, 0.26]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>
      {[-0.1, 0.1].map((lx, i) => (
        <group key={i}>
          <mesh position={[lx, 0.53, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.066, 0.056, 0.36, 8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.28, 0.37]}>
            <cylinderGeometry args={[0.054, 0.044, 0.42, 8]} />
            <meshStandardMaterial color="#1E293B" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.04, 0.43]}>
            <boxGeometry args={[0.1, 0.07, 0.2]} />
            <meshStandardMaterial color="#0F172A" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Articulated Upper Torso + Seamless Shoulder Caps + Arms + Head */}
      <group ref={upperRef} position={[0, 0.59, -0.02]}>
        {/* Sculpted Upper Chest */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.145, 0.48, 12]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>
        {/* Shoulder Bridge Capsule so shoulders never look detached */}
        <mesh position={[0, 0.44, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.072, 0.27, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.55} />
        </mesh>
        {/* Biometric Status Chest Badge */}
        <mesh position={[0, 0.32, 0.17]}>
          <boxGeometry args={[0.11, 0.032, 0.018]} />
          <meshBasicMaterial color={meta.hex} />
        </mesh>

        {/* Left Arm with Seamless Shoulder Cap */}
        <group ref={leftArmRef} position={[-0.185, 0.43, 0.01]}>
          <mesh>
            <sphereGeometry args={[0.062, 10, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.32, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]}>
            <sphereGeometry args={[0.044, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Right Arm with Seamless Shoulder Cap */}
        <group ref={rightArmRef} position={[0.185, 0.43, 0.01]}>
          <mesh>
            <sphereGeometry args={[0.062, 10, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.32, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]}>
            <sphereGeometry args={[0.044, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Articulated Head */}
        <group ref={headRef} position={[0, 0.52, 0.01]}>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.05, 0.058, 0.09, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.165, 0.01]} castShadow>
            <sphereGeometry args={[0.112, 12, 10]} />
            <meshStandardMaterial color={skinColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.205, -0.02]}>
            <sphereGeometry args={[0.116, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#18181B" roughness={0.75} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Articulated Standing Frontdesk Triage Nurse with Arms, Hands on Console, & Clinical Stethoscope */
function FrontdeskNurse() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.14;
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
      {/* Clinical Scrubs Tunic + Shoulder Bridge + ID Badge */}
      <mesh position={[0, 1.15, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.145, 0.56, 12]} />
        <meshStandardMaterial color="#E0F7FF" roughness={0.42} />
      </mesh>
      <mesh position={[0, 1.36, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.068, 0.26, 6, 10]} />
        <meshStandardMaterial color="#E0F7FF" roughness={0.42} />
      </mesh>
      {/* Stethoscope Accent around Collar */}
      <mesh position={[0, 1.38, 0.03]} rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[0.105, 0.015, 8, 20]} />
        <meshStandardMaterial color="#0F172A" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.24, 0.16]}>
        <boxGeometry args={[0.12, 0.04, 0.02]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>
      {/* Articulated Arms Reaching Forward toward Triage Desk Monitors */}
      {[-0.185, 0.185].map((ax, i) => (
        <group key={i} position={[ax, 1.34, 0.02]} rotation={[-0.58, 0, i === 0 ? 0.12 : -0.12]}>
          <mesh>
            <sphereGeometry args={[0.058, 8, 8]} />
            <meshStandardMaterial color="#E0F7FF" roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.17, 0.03]}>
            <cylinderGeometry args={[0.045, 0.04, 0.34, 8]} />
            <meshStandardMaterial color="#E0F7FF" roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.35, 0.05]}>
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
          </mesh>
        </group>
      ))}
      {/* Neck & Head */}
      <mesh position={[0, 1.46, 0]}>
        <cylinderGeometry args={[0.046, 0.054, 0.09, 8]} />
        <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.57, 0]}>
        <sphereGeometry args={[0.11, 12, 10]} />
        <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.61, -0.02]}>
        <sphereGeometry args={[0.114, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#18181B" roughness={0.75} />
      </mesh>
    </group>
  );
}

/** Animated 3D Rapid-Response Nurse gliding cleanly along the center corridor from Frontdesk -> Seat -> Doctor Door */
function DispatchedNurseRunner({ dispatch }: { dispatch: DispatchAnimation }) {
  const runnerRef = useRef<THREE.Group>(null);
  const coords = SEAT_COORDS[dispatch.seatId] ?? SEAT_COORDS.A4;

  const color =
    dispatch.kind === "code_blue"
      ? "#E11D48"
      : dispatch.kind === "pain"
        ? "#EA580C"
        : dispatch.kind === "sleep_check"
          ? "#D97706"
          : "#7C3AED";

  const waypoints = useMemo<[number, number, number][]>(() => {
    const start: [number, number, number] = [FRONTDESK_STATION.x + 1.4, 0.04, -3.15];
    const aisleMid: [number, number, number] = [0, 0.04, -3.15];
    const seatRow: [number, number, number] = [0, 0.04, coords[1] + 0.85];
    const seatFront: [number, number, number] = [coords[0], 0.04, coords[1] + 0.85];
    const doctorEntry: [number, number, number] = [DOCTOR_DOOR.x, 0.04, DOCTOR_DOOR.z + 0.85];
    return dispatch.kind === "sleep_check"
      ? [start, aisleMid, seatRow, seatFront]
      : [start, aisleMid, seatRow, seatFront, seatRow, [0, 0.04, -3.15], [DOCTOR_DOOR.x, 0.04, -3.15], doctorEntry];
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
        {/* Ground Alert Pulse Ring under rushing nurse */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
          <ringGeometry args={[0.28, 0.42, 24]} />
          <meshBasicMaterial color={color} transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
        {/* Legs */}
        <mesh position={[-0.08, 0.44, 0]}>
          <cylinderGeometry args={[0.055, 0.046, 0.86, 8]} />
          <meshStandardMaterial color="#112442" roughness={0.5} />
        </mesh>
        <mesh position={[0.08, 0.44, 0]}>
          <cylinderGeometry args={[0.055, 0.046, 0.86, 8]} />
          <meshStandardMaterial color="#112442" roughness={0.5} />
        </mesh>
        {/* Scrubs Torso + Shoulders + Arms */}
        <mesh position={[0, 1.12, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.14, 0.56, 10]} />
          <meshStandardMaterial
            color="#FFFFFF"
            emissive={color}
            emissiveIntensity={0.25}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[0, 1.34, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.064, 0.25, 6, 8]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
        </mesh>
        {[-0.18, 0.18].map((ax, i) => (
          <group key={i} position={[ax, 1.32, 0]} rotation={[i === 0 ? 0.35 : -0.35, 0, 0]}>
            <mesh position={[0, -0.16, 0]}>
              <cylinderGeometry args={[0.042, 0.038, 0.32, 8]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
            </mesh>
            <mesh position={[0, -0.33, 0]}>
              <sphereGeometry args={[0.04, 8, 8]} />
              <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
            </mesh>
          </group>
        ))}
        {/* Head */}
        <mesh position={[0, 1.54, 0]}>
          <sphereGeometry args={[0.11, 10, 8]} />
          <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
        </mesh>
        <mesh position={[0, 1.58, -0.02]}>
          <sphereGeometry args={[0.114, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color="#18181B" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

export default function WardCharacters() {
  const seats = useWardStore((s) => s.seats);
  const activeDispatches = useWardStore((s) => s.activeDispatches);

  return (
    <group>
      <FrontdeskNurse />
      {seats.map((seat, idx) => (
        <SeatedPatient key={seat.id} seat={seat} idx={idx} />
      ))}
      {activeDispatches.map((d) => (
        <DispatchedNurseRunner key={d.id} dispatch={d} />
      ))}
    </group>
  );
}
