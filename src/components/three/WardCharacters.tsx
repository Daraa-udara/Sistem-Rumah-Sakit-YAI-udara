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

// Shared geometries for all 8 seated patients (eliminates ~120 duplicate BufferGeometry allocations)
const PATIENT_GEOS = {
  footShadow: new THREE.PlaneGeometry(0.56, 0.44),
  pelvis: new THREE.BoxGeometry(0.34, 0.12, 0.26),
  thigh: new THREE.CapsuleGeometry(0.058, 0.26, 4, 8),
  shin: new THREE.CapsuleGeometry(0.046, 0.32, 4, 8),
  shoe: new THREE.BoxGeometry(0.095, 0.068, 0.2),
  torso: new THREE.CylinderGeometry(0.175, 0.145, 0.48, 10),
  shoulders: new THREE.CapsuleGeometry(0.07, 0.26, 4, 8),
  collar: new THREE.CylinderGeometry(0.085, 0.095, 0.045, 8),
  chestTag: new THREE.BoxGeometry(0.09, 0.025, 0.015),
  shoulderJoint: new THREE.SphereGeometry(0.06, 8, 6),
  arm: new THREE.CapsuleGeometry(0.043, 0.24, 4, 6),
  hand: new THREE.SphereGeometry(0.042, 6, 6),
  neck: new THREE.CylinderGeometry(0.048, 0.056, 0.09, 8),
  head: new THREE.SphereGeometry(0.11, 12, 10),
  hair: new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
};

// Shared GPU-friendly unit geometries & materials for 60 FPS holographic AI skeletons
const HOLO_GEOS = {
  boneUnit: new THREE.CylinderGeometry(1, 1, 1, 8),
  vertebra: new THREE.SphereGeometry(0.018, 8, 6),
  joint: new THREE.SphereGeometry(0.024, 8, 6),
  rib: new THREE.TorusGeometry(0.145, 0.0085, 6, 18),
  pelvis: new THREE.TorusGeometry(0.115, 0.01, 6, 18),
  skull: new THREE.IcosahedronGeometry(0.122, 1),
  eyeRing: new THREE.RingGeometry(0.012, 0.02, 12),
};

const holoMatCache = new Map<
  string,
  {
    bone: THREE.MeshStandardMaterial;
    skull: THREE.MeshBasicMaterial;
    eye: THREE.MeshBasicMaterial;
  }
>();

function getHoloMaterials(color: string) {
  let entry = holoMatCache.get(color);
  if (!entry) {
    entry = {
      bone: new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.55,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
      skull: new THREE.MeshBasicMaterial({
        color,
        wireframe: true,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
      eye: new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    };
    holoMatCache.set(color, entry);
  }
  return entry;
}

/** Thin glowing bone cylinder connecting two 3D anatomical joints (zero geometry allocation) */
function HoloBone({
  a,
  b,
  color,
  radius = 0.011,
}: {
  a: [number, number, number];
  b: [number, number, number];
  color: string;
  radius?: number;
}) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(vb, va);
    const length = Math.max(0.01, dir.length());
    const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    return { pos: [mid.x, mid.y, mid.z] as [number, number, number], quat: q, len: length };
  }, [a, b]);

  const mats = getHoloMaterials(color);

  return (
    <mesh
      position={pos}
      quaternion={quat}
      scale={[radius, len, radius]}
      geometry={HOLO_GEOS.boneUnit}
      material={mats.bone}
    />
  );
}

/** Translucent Holographic Cyan/Emerald/Crimson Anatomical Ribcage & Spine Overlay */
function HolographicAnatomicalTorso({ color }: { color: string }) {
  const mats = getHoloMaterials(color);
  return (
    <group position={[0, 0, 0.03]}>
      <HoloBone a={[0, 0.02, -0.02]} b={[0, 0.48, -0.01]} color={color} radius={0.013} />
      {[0.08, 0.16, 0.24, 0.32, 0.4, 0.46].map((vy, i) => (
        <mesh
          key={`v-${i}`}
          position={[0, vy, -0.015]}
          geometry={HOLO_GEOS.vertebra}
          material={mats.bone}
        />
      ))}
      {[0.2, 0.26, 0.32, 0.38].map((ry, i) => {
        const sc = i === 1 || i === 2 ? 1.08 : 0.95;
        return (
          <mesh
            key={`rib-${i}`}
            position={[0, ry, 0.01]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.05 * sc, 0.72 * sc, 1]}
            geometry={HOLO_GEOS.rib}
            material={mats.bone}
          />
        );
      })}
      <HoloBone a={[-0.185, 0.43, 0.0]} b={[0.185, 0.43, 0.0]} color={color} radius={0.011} />
      {[
        [-0.185, 0.43, 0.0],
        [0.185, 0.43, 0.0],
        [0, 0.02, 0.0],
      ].map(([jx, jy, jz], i) => (
        <mesh
          key={`j-${i}`}
          position={[jx, jy, jz]}
          geometry={HOLO_GEOS.joint}
          material={mats.bone}
        />
      ))}
      <mesh
        position={[0, 0.04, 0.01]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[1.1, 0.65, 1]}
        geometry={HOLO_GEOS.pelvis}
        material={mats.bone}
      />
    </group>
  );
}

/** Holographic Wireframe Cranium & Luminous Eye-Aspect-Ratio (EAR) Landmark Rings */
function HolographicSkullMesh({ color }: { color: string }) {
  const mats = getHoloMaterials(color);
  return (
    <group position={[0, 0.165, 0.015]}>
      <mesh scale={[0.96, 1.12, 1.02]} geometry={HOLO_GEOS.skull} material={mats.skull} />
      {[-0.038, 0.038].map((ex, i) => (
        <mesh
          key={i}
          position={[ex, 0.015, 0.112]}
          geometry={HOLO_GEOS.eyeRing}
          material={mats.eye}
        />
      ))}
    </group>
  );
}

/**
 * Articulated, proportionally believable 3D Seated Patient.
 * - Capsule limbs, rounded shoulders, grounded contact shadow, natural attire tones.
 * - Renders a tiny glowing smartphone prop for Seat B1 ("Phone Safe").
 * - Supports the Landing Page's 6-second auto-play Hero Loop on Seat A4 without mutating store alarms.
 * - Supports glowing holographic AI Detection anatomical skeleton & eye landmark overlay.
 */
function SeatedPatient({
  seat,
  idx,
  heroDemoPhase,
  contactShadowTex,
  showAiDetection = false,
}: {
  seat: SeatState;
  idx: number;
  heroDemoPhase?: HeroDemoPhase;
  contactShadowTex?: THREE.CanvasTexture;
  showAiDetection?: boolean;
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

  const holoHex =
    effectiveStatus === "CRITICAL_FAINT"
      ? "#FF3B5C"
      : holdingPhone
        ? "#10B981"
        : "#00E5FF";

  return (
    <group position={[coords[0], 0, coords[1]]}>
      {/* Soft Grounded Contact Shadow beneath Feet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.39]} geometry={PATIENT_GEOS.footShadow}>
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.75} />
      </mesh>

      {/* Seated Lower Body (Grounded on ergonomic cushion at y = 0.51 and floor at y = 0) */}
      <mesh position={[0, 0.54, 0.02]} geometry={PATIENT_GEOS.pelvis}>
        <meshStandardMaterial color="#1E293B" roughness={0.72} />
      </mesh>
      {[-0.1, 0.1].map((lx, i) => (
        <group key={i}>
          <mesh position={[lx, 0.535, 0.22]} rotation={[Math.PI / 2, 0, 0]} geometry={PATIENT_GEOS.thigh}>
            <meshStandardMaterial color="#273449" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.28, 0.37]} geometry={PATIENT_GEOS.shin}>
            <meshStandardMaterial color="#273449" roughness={0.75} />
          </mesh>
          <mesh position={[lx, 0.04, 0.43]} geometry={PATIENT_GEOS.shoe}>
            <meshStandardMaterial color="#1E293B" roughness={0.52} />
          </mesh>
          {showAiDetection && (
            <>
              <HoloBone a={[lx, 0.535, 0.06]} b={[lx, 0.535, 0.37]} color={holoHex} radius={0.01} />
              <HoloBone a={[lx, 0.535, 0.37]} b={[lx, 0.08, 0.38]} color={holoHex} radius={0.009} />
            </>
          )}
        </group>
      ))}

      {/* Articulated Upper Torso + Seamless Capsule Shoulders + Arms + Head */}
      <group ref={upperRef} position={[0, 0.59, -0.02]}>
        {/* Sculpted Upper Chest */}
        <mesh position={[0, 0.25, 0]} castShadow geometry={PATIENT_GEOS.torso}>
          <meshStandardMaterial color={shirtColor} roughness={0.62} />
        </mesh>
        {/* Seamless Shoulder Bridge */}
        <mesh position={[0, 0.44, 0]} rotation={[0, 0, Math.PI / 2]} geometry={PATIENT_GEOS.shoulders}>
          <meshStandardMaterial color={shirtColor} roughness={0.62} />
        </mesh>
        {/* Subtle Clinical Collar Detail */}
        <mesh position={[0, 0.48, 0.03]} geometry={PATIENT_GEOS.collar}>
          <meshStandardMaterial color="#E2E8F0" roughness={0.6} />
        </mesh>
        {/* Subtle Biometric Chest Indicator */}
        <mesh position={[0, 0.32, 0.17]} geometry={PATIENT_GEOS.chestTag}>
          <meshBasicMaterial color={meta.hex} />
        </mesh>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.185, 0.43, 0.01]}>
          <mesh geometry={PATIENT_GEOS.shoulderJoint}>
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]} geometry={PATIENT_GEOS.arm}>
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]} geometry={PATIENT_GEOS.hand}>
            <meshStandardMaterial color={skinColor} roughness={0.58} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.185, 0.43, 0.01]}>
          <mesh geometry={PATIENT_GEOS.shoulderJoint}>
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.16, 0.05]} rotation={[0.3, 0, 0]} geometry={PATIENT_GEOS.arm}>
            <meshStandardMaterial color={shirtColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.31, 0.11]} geometry={PATIENT_GEOS.hand}>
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
          {showAiDetection && <HolographicSkullMesh color={holoHex} />}
        </group>

        {/* Holographic Anatomical Skeleton Overlay during AI Detection */}
        {showAiDetection && <HolographicAnatomicalTorso color={holoHex} />}

        {/* Emerald Phone-Glance Vector connecting Eyes -> Smartphone on Phone-Safe Patient */}
        {showAiDetection && holdingPhone && (
          <HoloBone a={[0, 0.66, 0.14]} b={[0, 0.24, 0.34]} color="#10B981" radius={0.008} />
        )}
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

/** Animated 3D Rapid-Response Triage Nurse walking smoothly with natural arm-and-leg stride */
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
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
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

  useFrame((state) => {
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
    const stride = Math.sin(state.clock.elapsedTime * 8.5);
    runnerRef.current.position.set(x, Math.abs(stride) * 0.035, z);
    runnerRef.current.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
    if (leftLegRef.current) leftLegRef.current.rotation.x = stride * 0.42;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -stride * 0.42;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -stride * 0.48;
    if (rightArmRef.current) rightArmRef.current.rotation.x = stride * 0.48;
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
        {/* Articulated Striding Scrub Trousers */}
        <mesh ref={leftLegRef} position={[-0.08, 0.44, 0]}>
          <capsuleGeometry args={[0.048, 0.68, 6, 8]} />
          <meshStandardMaterial color="#0F766E" roughness={0.55} />
        </mesh>
        <mesh ref={rightLegRef} position={[0.08, 0.44, 0]}>
          <capsuleGeometry args={[0.048, 0.68, 6, 8]} />
          <meshStandardMaterial color="#0F766E" roughness={0.55} />
        </mesh>
        {/* Teal Clinical Scrubs Torso + Stethoscope + ID Badge */}
        <mesh position={[0, 1.12, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.14, 0.56, 12]} />
          <meshStandardMaterial color="#0D9488" roughness={0.48} />
        </mesh>
        <mesh position={[0, 1.33, 0.06]} rotation={[0.32, 0, 0]}>
          <torusGeometry args={[0.095, 0.012, 6, 14, Math.PI]} />
          <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0.08, 1.2, 0.165]}>
          <boxGeometry args={[0.06, 0.08, 0.012]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
        <mesh position={[0, 1.34, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.064, 0.25, 6, 8]} />
          <meshStandardMaterial color="#0D9488" roughness={0.48} />
        </mesh>
        <group ref={leftArmRef} position={[-0.18, 1.32, 0]}>
          <mesh position={[0, -0.16, 0]}>
            <capsuleGeometry args={[0.04, 0.24, 6, 8]} />
            <meshStandardMaterial color="#0D9488" roughness={0.48} />
          </mesh>
          <mesh position={[0, -0.33, 0]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.18, 1.32, 0]}>
          <mesh position={[0, -0.16, 0]}>
            <capsuleGeometry args={[0.04, 0.24, 6, 8]} />
            <meshStandardMaterial color="#0D9488" roughness={0.48} />
          </mesh>
          <mesh position={[0, -0.33, 0]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#E8BE9E" roughness={0.55} />
          </mesh>
        </group>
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
  showAiDetection = false,
}: {
  heroDemoPhase?: HeroDemoPhase;
  showAiDetection?: boolean;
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
          showAiDetection={showAiDetection}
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
