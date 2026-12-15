"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";
import { createContactShadowTexture } from "./proceduralTextures";
import type { DispatchAnimation, SeatState } from "@/lib/types";

export type HeroDemoPhase = "calm" | "slump" | "alert" | "dispatch" | null;

// Calm, believable everyday patient wardrobe tones so status rings & clinical uniforms pop naturally
const EVERYDAY_ATTIRE = [
  "#475569", // Slate knit
  "#54718B", // Steel blue
  "#5D7366", // Muted sage
  "#7C6054", // Warm terracotta
  "#4B617A", // Soft denim
  "#6B5E78", // Heather plum
  "#4A6F73", // Muted teal
  "#5B6472", // Charcoal
];
const SKIN_TONES = ["#E8BE9E", "#D9A47D", "#C48A64", "#F0CAAE"];

/**
 * Articulated, proportionally believable 3D Seated Patient.
 * - Capsule limbs, rounded shoulders, grounded contact shadow, natural attire tones.
 * - Renders a tiny glowing smartphone prop for Seat B1 ("Phone Safe").
 * - Supports the Landing Page's 6-second auto-play Hero Loop on Seat A4 without mutating store alarms.
 */
function SeatedPatient({
  seat,
  idx,
  heroDemoPhase,
  contactShadowTex,
}: {
  seat: SeatState;
  idx: number;
  heroDemoPhase?: HeroDemoPhase;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const upperRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);

  const coords = SEAT_COORDS[seat.id];
  const shirtColor = EVERYDAY_ATTIRE[idx % EVERYDAY_ATTIRE.length];
  const skinColor = SKIN_TONES[idx % SKIN_TONES.length];

  // During initial landing page Hero Loop (before user clicks), animate Seat A4 cleanly through calm -> slump -> alert -> dispatch
  const effectiveStatus =
    seat.id === "A4" && heroDemoPhase
      ? heroDemoPhase === "calm"
        ? "SAFE"
        : "CRITICAL_FAINT"
      : seat.status;
  const meta = getStatusMeta(effectiveStatus);
  const holdingPhone =
    seat.postureContext === "LOOKING_DOWN_PHONE" && effectiveStatus === "SAFE";

  useFrame((state, delta) => {
    if (!upperRef.current || !headRef.current || !leftArmRef.current || !rightArmRef.current) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.1);

    let targetTorsoRoll = 0;
    let targetTorsoPitch = 0;
    let targetHeadRoll = 0;
    let targetHeadPitch = 0;
    let targetLeftArmPitch = 0.2;
    let targetRightArmPitch = 0.2;
    let targetLeftArmRoll = 0.05;
    let targetRightArmRoll = -0.05;

    if (effectiveStatus === "CRITICAL_FAINT") {
      // Unmistakable lateral head roll (>= 28 deg) + drooping shoulder slump cleanly inside armrests
      targetTorsoRoll = 0.36;
      targetTorsoPitch = 0.34;
      targetHeadRoll = 0.42;
      targetHeadPitch = 0.36;
      targetLeftArmPitch = 0.36;
      targetRightArmPitch = 0.24;
      targetLeftArmRoll = 0.16;
      targetRightArmRoll = -0.14;
    } else if (effectiveStatus === "PAIN_DISTRESS") {
      // Leaning forward clutching chest with subtle tremor
      const tremor = Math.sin(t * 14) * 0.025;
      targetTorsoPitch = 0.28 + tremor;
      targetHeadPitch = 0.2;
      targetLeftArmPitch = 0.88;
      targetRightArmPitch = 0.88;
      targetLeftArmRoll = 0.54;
      targetRightArmRoll = -0.54;
    } else if (effectiveStatus === "SLEEPING_WARNING") {
      // Upright torso, head nodded softly forward with gentle breathing cadence
      targetTorsoPitch = 0.04 + Math.sin(t * 1.3) * 0.015;
      targetHeadPitch = 0.34 + Math.sin(t * 1.3) * 0.035;
      targetLeftArmPitch = 0.32;
      targetRightArmPitch = 0.32;
      targetLeftArmRoll = 0.12;
      targetRightArmRoll = -0.12;
    } else if (holdingPhone) {
      // Looking slightly down holding a glowing smartphone in both hands
      targetHeadPitch = 0.28;
      targetTorsoPitch = 0.06;
      targetLeftArmPitch = 0.72;
      targetRightArmPitch = 0.72;
      targetLeftArmRoll = 0.34;
      targetRightArmRoll = -0.34;
    } else {
      // Calm upright seated posture with subtle breathing
      targetHeadPitch = Math.sin(t * 0.9 + idx) * 0.032;
      targetTorsoPitch = Math.sin(t * 1.5 + idx) * 0.014;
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
      {/* Soft Grounded Contact Shadow beneath Feet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.39]}>
        <planeGeometry args={[0.56, 0.44]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.75} />
      </mesh>

      {/* Seated Lower Body (Grounded on ergonomic cushion at y = 0.51 and floor at y = 0) */}
      <mesh position={[0, 0.54, 0.02]}>
        <boxGeometry args={[0.34, 0.12, 0.26]} />
        <meshStandardMaterial color="#1E293B" roughness={0.72} />
      </mesh>
      {[-0.1, 0.1].map((lx, i) => (
        <group key={i}>
          <mesh position={[lx, 0.535, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.058, 0.26, 6, 10]} />
            <meshStandardMaterial color="#273449" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.28, 0.37]}>
            <capsuleGeometry args={[0.046, 0.32, 6, 10]} />
            <meshStandardMaterial color="#273449" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.04, 0.43]}>
            <boxGeometry args={[0.095, 0.068, 0.2]} />
            <meshStandardMaterial color="#1E293B" roughness={0.52} />
          </mesh>
        </group>
      ))}

      {/* Articulated Upper Torso + Seamless Capsule Shoulders + Arms + Head */}
      <group ref={upperRef} position={[0, 0.59, -0.02]}>
        {/* Sculpted Upper Chest */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.175, 0.145, 0.48, 12]} />
          <meshStandardMaterial color={shirtColor} roughness={0.62} />
        </mesh>
        {/* Seamless Shoulder Bridge */}
        <mesh position={[0, 0.44, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.07, 0.26, 6, 10]} />
          <meshStandardMaterial color={shirtColor} roughness={0.62} />
        </mesh>
        {/* Subtle Clinical Collar Detail */}
        <mesh position={[0, 0.48, 0.03]}>
          <cylinderGeometry args={[0.085, 0.095, 0.045, 10]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.6} />
        </mesh>
        {/* Subtle Biometric Chest Indicator */}
        <mesh position={[0, 0.32, 0.17]}>
          <boxGeometry args={[0.09, 0.025, 0.015]} />
          <meshBasicMaterial color={meta.hex} />
        </mesh>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.185, 0.43, 0.01]}>
          <mesh>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]}>
            <capsuleGeometry args={[0.043, 0.24, 6, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]}>
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.58} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.185, 0.43, 0.01]}>
          <mesh>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]}>
            <capsuleGeometry args={[0.043, 0.24, 6, 8]} />
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]}>
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.58} />
          </mesh>
        </group>

        {/* Glowing Smartphone Prop for Phone-Lookdown Guard Demo (Seat B1) */}
        {holdingPhone && (
          <group position={[0, 0.23, 0.34]} rotation={[-0.78, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.085, 0.145, 0.012]} />
              <meshStandardMaterial color="#0F172A" metalness={0.5} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.008]}>
              <planeGeometry args={[0.072, 0.128]} />
              <meshStandardMaterial color="#E0F2FE" emissive="#38BDF8" emissiveIntensity={1.1} />
            </mesh>
          </group>
        )}

        {/* Articulated Neck & Head */}
        <group ref={headRef} position={[0, 0.52, 0.01]}>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.048, 0.056, 0.09, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.165, 0.01]} castShadow>
            <sphereGeometry args={[0.11, 14, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.54} />
          </mesh>
          <mesh position={[0, 0.205, -0.02]}>
            <sphereGeometry args={[0.115, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color="#18181B" roughness={0.75} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Articulated Standing Frontdesk Triage Nurse in Crisp Clinical Scrubs */
function FrontdeskNurse({ contactShadowTex }: { contactShadowTex?: THREE.CanvasTexture }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.12;
    }
  });
  return (
    <group
      ref={ref}
      position={[FRONTDESK_STATION.nurseX, 0, FRONTDESK_STATION.nurseZ]}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[0.62, 0.62]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.8} />
      </mesh>
      <mesh position={[-0.09, 0.44, 0]}>
        <capsuleGeometry args={[0.052, 0.72, 6, 8]} />
        <meshStandardMaterial color="#0F2A4A" roughness={0.6} />
      </mesh>
      <mesh position={[0.09, 0.44, 0]}>
        <capsuleGeometry args={[0.052, 0.72, 6, 8]} />
        <meshStandardMaterial color="#0F2A4A" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.145, 0.56, 12]} />
        <meshStandardMaterial color="#E0F7FF" roughness={0.44} />
      </mesh>
      <mesh position={[0, 1.36, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.068, 0.26, 6, 10]} />
        <meshStandardMaterial color="#E0F7FF" roughness={0.44} />
      </mesh>
      {/* Clinical Stethoscope */}
      <mesh position={[0, 1.38, 0.03]} rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[0.105, 0.015, 8, 20]} />
        <meshStandardMaterial color="#0F172A" roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.24, 0.16]}>
        <boxGeometry args={[0.11, 0.038, 0.02]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>
      {[-0.185, 0.185].map((ax, i) => (
        <group key={i} position={[ax, 1.34, 0.02]} rotation={[-0.58, 0, i === 0 ? 0.12 : -0.12]}>
          <mesh>
            <sphereGeometry args={[0.058, 8, 8]} />
            <meshStandardMaterial color="#E0F7FF" roughness={0.44} />
          </mesh>
          <mesh position={[0, -0.17, 0.03]}>
            <capsuleGeometry args={[0.042, 0.25, 6, 8]} />
            <meshStandardMaterial color="#E0F7FF" roughness={0.44} />
          </mesh>
          <mesh position={[0, -0.35, 0.05]}>
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.46, 0]}>
        <cylinderGeometry args={[0.046, 0.054, 0.09, 8]} />
        <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.57, 0]}>
        <sphereGeometry args={[0.11, 14, 12]} />
        <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.61, -0.02]}>
        <sphereGeometry args={[0.114, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#18181B" roughness={0.75} />
      </mesh>
    </group>
  );
}

/** Animated 3D Rapid-Response Nurse gliding cleanly along the illuminated floor pathway */
function DispatchedNurseRunner({
  dispatch,
  contactShadowTex,
  loopDurationSec = 9.0,
}: {
  dispatch: DispatchAnimation;
  contactShadowTex?: THREE.CanvasTexture;
  loopDurationSec?: number;
}) {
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
    const elapsedSec = Math.max(0, (Date.now() - dispatch.startedAt) / 1000);
    const progress = (elapsedSec % loopDurationSec) / loopDurationSec;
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
      <Line points={waypoints} color={color} lineWidth={3.5} transparent opacity={0.92} />
      <group ref={runnerRef}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
          <planeGeometry args={[0.65, 0.65]} />
          <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.7} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
          <ringGeometry args={[0.28, 0.42, 24]} />
          <meshBasicMaterial color={color} transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-0.08, 0.44, 0]}>
          <capsuleGeometry args={[0.048, 0.7, 6, 8]} />
          <meshStandardMaterial color="#112442" roughness={0.5} />
        </mesh>
        <mesh position={[0.08, 0.44, 0]}>
          <capsuleGeometry args={[0.048, 0.7, 6, 8]} />
          <meshStandardMaterial color="#112442" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.12, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.14, 0.56, 12]} />
          <meshStandardMaterial
            color="#FFFFFF"
            emissive={color}
            emissiveIntensity={0.22}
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
              <capsuleGeometry args={[0.04, 0.24, 6, 8]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
            </mesh>
            <mesh position={[0, -0.33, 0]}>
              <sphereGeometry args={[0.04, 8, 8]} />
              <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 1.54, 0]}>
          <sphereGeometry args={[0.11, 12, 10]} />
          <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
        </mesh>
        <mesh position={[0, 1.58, -0.02]}>
          <sphereGeometry args={[0.114, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color="#18181B" roughness={0.75} />
        </mesh>
      </group>
    </group>
  );
}

export default function WardCharacters({
  heroDemoPhase = null,
}: {
  heroDemoPhase?: HeroDemoPhase;
}) {
  const seats = useWardStore((s) => s.seats);
  const activeDispatches = useWardStore((s) => s.activeDispatches);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const heroDispatchStartRef = useRef<number>(Date.now());

  useEffect(() => {
    if (heroDemoPhase === "dispatch") {
      heroDispatchStartRef.current = Date.now();
    }
  }, [heroDemoPhase]);

  useEffect(() => {
    return () => {
      contactShadowTex?.dispose();
    };
  }, [contactShadowTex]);

  const heroDemoDispatch: DispatchAnimation | null =
    heroDemoPhase === "dispatch" && activeDispatches.length === 0
      ? {
          id: "HERO-LOOP-NURSE",
          seatId: "A4",
          label: "Nurse En Route",
          kind: "code_blue",
          startedAt: heroDispatchStartRef.current,
        }
      : null;

  return (
    <group>
      <FrontdeskNurse contactShadowTex={contactShadowTex} />
      {seats.map((seat, idx) => (
        <SeatedPatient
          key={seat.id}
          seat={seat}
          idx={idx}
          heroDemoPhase={heroDemoPhase}
          contactShadowTex={contactShadowTex}
        />
      ))}
      {activeDispatches.map((d) => (
        <DispatchedNurseRunner key={d.id} dispatch={d} contactShadowTex={contactShadowTex} />
      ))}
      {heroDemoDispatch && (
        <DispatchedNurseRunner
          dispatch={heroDemoDispatch}
          contactShadowTex={contactShadowTex}
          loopDurationSec={4.2}
        />
      )}
    </group>
  );
}
