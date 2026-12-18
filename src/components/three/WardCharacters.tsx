"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";
import { createContactShadowTexture } from "./proceduralTextures";
import { bakeColoredPart, bakeTexturedPart, mergeBaked } from "./geoBatch";
import type { DispatchAnimation, SeatState } from "@/lib/types";

export type HeroDemoPhase = "calm" | "slump" | "alert" | "dispatch" | null;

const EVERYDAY_ATTIRE = [
  "#475569",
  "#54718B",
  "#5D7366",
  "#7C6054",
  "#4B617A",
  "#6B5E78",
  "#4A6F73",
  "#5B6472",
];
const SKIN_TONES = ["#E8BE9E", "#D9A47D", "#C48A64", "#F0CAAE"];

/** Pre-merged geometries for ALL 8 patients + Nurses (collapses ~85 draw calls -> ~19 draw calls!) */
const CHAR_GEOS = (() => {
  const lowerBody = mergeBaked([
    bakeColoredPart(new THREE.BoxGeometry(0.34, 0.12, 0.26), [0, 0.54, 0.02], "#1E293B"),
    ...[-0.1, 0.1].flatMap((lx) => [
      bakeColoredPart(new THREE.CapsuleGeometry(0.058, 0.26, 4, 6), [lx, 0.535, 0.22], "#273449", [Math.PI / 2, 0, 0]),
      bakeColoredPart(new THREE.CapsuleGeometry(0.046, 0.32, 4, 6), [lx, 0.28, 0.37], "#273449"),
      bakeColoredPart(new THREE.BoxGeometry(0.095, 0.068, 0.2), [lx, 0.04, 0.43], "#1E293B"),
    ]),
  ]);

  // Calm torso with resting arms baked in (only 1 draw call for upper body on calm/sleeping seats!)
  const torsoWithRestingArms = mergeBaked([
    bakeTexturedPart(new THREE.CylinderGeometry(0.175, 0.145, 0.48, 8), [0, 0.25, 0]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.07, 0.26, 4, 6), [0, 0.44, 0], [0, 0, Math.PI / 2]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [-0.19, 0.27, 0.08], [-0.35, 0, 0.06]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [0.19, 0.27, 0.08], [-0.35, 0, -0.06]),
  ]);

  // Torso with raised arms for active gesture seats (Phone / Pain / Slump)
  const torsoClutching = mergeBaked([
    bakeTexturedPart(new THREE.CylinderGeometry(0.175, 0.145, 0.48, 8), [0, 0.25, 0]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.07, 0.26, 4, 6), [0, 0.44, 0], [0, 0, Math.PI / 2]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [-0.14, 0.3, 0.17], [-0.85, 0, 0.55]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [0.14, 0.3, 0.17], [-0.85, 0, -0.55]),
  ]);

  const torsoPhone = mergeBaked([
    bakeTexturedPart(new THREE.CylinderGeometry(0.175, 0.145, 0.48, 8), [0, 0.25, 0]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.07, 0.26, 4, 6), [0, 0.44, 0], [0, 0, Math.PI / 2]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [-0.14, 0.28, 0.18], [-0.72, 0, 0.34]),
    bakeTexturedPart(new THREE.CapsuleGeometry(0.043, 0.26, 4, 6), [0.14, 0.28, 0.18], [-0.72, 0, -0.34]),
  ]);

  // Merged Neck + Head + Hair (3 meshes -> 1 vertex-colored draw call!)
  const makeHead = (skinHex: string) =>
    mergeBaked([
      bakeColoredPart(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 6), [0, 0.04, 0], skinHex),
      bakeColoredPart(new THREE.SphereGeometry(0.11, 10, 8), [0, 0.165, 0.01], skinHex),
      bakeColoredPart(new THREE.SphereGeometry(0.115, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), [0, 0.205, -0.02], "#18181B"),
    ]);

  const headsBySkin = SKIN_TONES.map(makeHead);

  // Standing Frontdesk Nurse merged into 1 single vertex-colored mesh (15 meshes -> 1 draw call!)
  const frontdeskNurse = mergeBaked([
    bakeColoredPart(new THREE.CapsuleGeometry(0.048, 0.68, 4, 6), [-0.08, 0.44, 0], "#0F766E"),
    bakeColoredPart(new THREE.CapsuleGeometry(0.048, 0.68, 4, 6), [0.08, 0.44, 0], "#0F766E"),
    bakeColoredPart(new THREE.CylinderGeometry(0.17, 0.14, 0.56, 10), [0, 1.12, 0], "#0D9488"),
    bakeColoredPart(new THREE.CapsuleGeometry(0.064, 0.25, 4, 6), [0, 1.34, 0], "#0D9488", [0, 0, Math.PI / 2]),
    bakeColoredPart(new THREE.CapsuleGeometry(0.04, 0.26, 4, 6), [-0.18, 1.15, 0.06], "#0D9488", [-0.3, 0, 0]),
    bakeColoredPart(new THREE.CapsuleGeometry(0.04, 0.26, 4, 6), [0.18, 1.15, 0.06], "#0D9488", [-0.3, 0, 0]),
    bakeColoredPart(new THREE.TorusGeometry(0.095, 0.012, 5, 12, Math.PI), [0, 1.33, 0.06], "#1E293B", [0.32, 0, 0]),
    bakeColoredPart(new THREE.BoxGeometry(0.06, 0.08, 0.012), [0.08, 1.2, 0.165], "#F8FAFC"),
    bakeColoredPart(new THREE.SphereGeometry(0.11, 10, 8), [0, 1.54, 0], "#E8BE9E"),
    bakeColoredPart(new THREE.SphereGeometry(0.114, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), [0, 1.58, -0.02], "#18181B"),
  ]);

  // Striding Dispatched Nurse Runner parts (14 meshes -> 4 draw calls!)
  const runnerUpper = mergeBaked([
    bakeColoredPart(new THREE.CylinderGeometry(0.17, 0.14, 0.56, 10), [0, 1.12, 0], "#0D9488"),
    bakeColoredPart(new THREE.CapsuleGeometry(0.064, 0.25, 4, 6), [0, 1.34, 0], "#0D9488", [0, 0, Math.PI / 2]),
    bakeColoredPart(new THREE.TorusGeometry(0.095, 0.012, 5, 12, Math.PI), [0, 1.33, 0.06], "#1E293B", [0.32, 0, 0]),
    bakeColoredPart(new THREE.BoxGeometry(0.06, 0.08, 0.012), [0.08, 1.2, 0.165], "#F8FAFC"),
    bakeColoredPart(new THREE.SphereGeometry(0.11, 10, 8), [0, 1.54, 0], "#E8BE9E"),
    bakeColoredPart(new THREE.SphereGeometry(0.114, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), [0, 1.58, -0.02], "#18181B"),
  ]);
  const runnerLeg = new THREE.CapsuleGeometry(0.048, 0.68, 4, 6);
  const runnerArm = mergeBaked([
    bakeColoredPart(new THREE.CapsuleGeometry(0.04, 0.24, 4, 6), [0, -0.16, 0], "#0D9488"),
    bakeColoredPart(new THREE.SphereGeometry(0.04, 6, 6), [0, -0.33, 0], "#E8BE9E"),
  ]);

  // Merged Holographic Anatomical Ribcage + Spine + Cranium Overlay (16 meshes -> 1 SINGLE InstancedMesh!)
  const holoFull = mergeBaked([
    bakeTexturedPart(new THREE.CylinderGeometry(0.013, 0.013, 0.46, 6), [0, 0.25, 0.01]),
    bakeTexturedPart(new THREE.CylinderGeometry(0.011, 0.011, 0.37, 6), [0, 0.43, 0.03], [0, 0, Math.PI / 2]),
    ...[0.2, 0.27, 0.34, 0.4].map((ry) =>
      bakeTexturedPart(new THREE.TorusGeometry(0.14, 0.0085, 5, 14), [0, ry, 0.04], [Math.PI / 2, 0, 0], [1.05, 0.72, 1]),
    ),
    bakeTexturedPart(new THREE.IcosahedronGeometry(0.125, 1), [0, 0.685, 0.025]),
  ]);

  return {
    lowerBody,
    torsoWithRestingArms,
    torsoClutching,
    torsoPhone,
    headsBySkin,
    frontdeskNurse,
    runnerUpper,
    runnerLeg,
    runnerArm,
    holoFull,
  };
})();

/** Instanced Lower Bodies + Contact Shadows for ALL 8 Seated Patients (16 meshes -> ONLY 2 draw calls!) */
function InstancedPatientBases({
  seats,
  contactShadowTex,
}: {
  seats: SeatState[];
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const lowerRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const ids = Object.keys(SEAT_COORDS);
    ids.forEach((id, i) => {
      const coords = SEAT_COORDS[id];
      const seat = seats.find((s) => s.id === id);
      const visible = seat && seat.status !== "EMPTY";
      if (visible) {
        dummy.position.set(coords[0], 0, coords[1]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lowerRef.current?.setMatrixAt(i, dummy.matrix);

        dummy.position.set(coords[0], 0.01, coords[1] + 0.39);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(0.56, 0.44, 1);
        dummy.updateMatrix();
        shadowRef.current?.setMatrixAt(i, dummy.matrix);
      } else {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        lowerRef.current?.setMatrixAt(i, dummy.matrix);
        shadowRef.current?.setMatrixAt(i, dummy.matrix);
      }
    });
    if (lowerRef.current) lowerRef.current.instanceMatrix.needsUpdate = true;
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true;
  }, [seats, dummy]);

  return (
    <group>
      <instancedMesh ref={shadowRef} args={[undefined, undefined, 8]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.75} />
      </instancedMesh>
      <instancedMesh ref={lowerRef} args={[CHAR_GEOS.lowerBody, undefined, 8]}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
    </group>
  );
}

/** Articulated Seated Patient Upper Body & Head (ONLY 2 draw calls per patient!) */
const SeatedPatientUpper = memo(function SeatedPatientUpper({
  seat,
  idx,
  heroDemoPhase,
}: {
  seat: SeatState;
  idx: number;
  heroDemoPhase?: HeroDemoPhase;
}) {
  const upperRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const coords = SEAT_COORDS[seat.id];
  const shirtColor = EVERYDAY_ATTIRE[idx % EVERYDAY_ATTIRE.length];
  const headGeo = CHAR_GEOS.headsBySkin[idx % CHAR_GEOS.headsBySkin.length];

  const effectiveStatus =
    seat.id === "A4" && heroDemoPhase
      ? heroDemoPhase === "calm"
        ? "SAFE"
        : "CRITICAL_FAINT"
      : seat.status;
  const holdingPhone = seat.postureContext === "LOOKING_DOWN_PHONE" && effectiveStatus === "SAFE";

  useFrame((state, delta) => {
    if (!upperRef.current || !headRef.current) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    let targetTorsoRoll = 0;
    let targetTorsoPitch = 0;
    let targetHeadRoll = 0;
    let targetHeadPitch = 0;

    if (effectiveStatus === "CRITICAL_FAINT") {
      targetTorsoRoll = -0.34;
      targetTorsoPitch = 0.26;
      targetHeadRoll = -0.58;
      targetHeadPitch = 0.38;
    } else if (effectiveStatus === "PAIN_DISTRESS") {
      targetTorsoPitch = 0.18 + Math.sin(t * 4.5) * 0.025;
      targetHeadPitch = 0.22;
      targetHeadRoll = Math.sin(t * 3.2) * 0.12;
    } else if (effectiveStatus === "SLEEPING_WARNING") {
      targetTorsoPitch = 0.04 + Math.sin(t * 1.3) * 0.015;
      targetHeadPitch = 0.34 + Math.sin(t * 1.3) * 0.035;
    } else if (holdingPhone) {
      targetHeadPitch = 0.28;
      targetTorsoPitch = 0.06;
    } else {
      targetHeadPitch = Math.sin(t * 0.9 + idx) * 0.032;
      targetTorsoPitch = Math.sin(t * 1.5 + idx) * 0.014;
    }

    upperRef.current.rotation.z = THREE.MathUtils.damp(upperRef.current.rotation.z, targetTorsoRoll, 5, dt);
    upperRef.current.rotation.x = THREE.MathUtils.damp(upperRef.current.rotation.x, targetTorsoPitch, 5, dt);
    headRef.current.rotation.z = THREE.MathUtils.damp(headRef.current.rotation.z, targetHeadRoll, 5, dt);
    headRef.current.rotation.x = THREE.MathUtils.damp(headRef.current.rotation.x, targetHeadPitch, 5, dt);
  });

  if (!coords || seat.status === "EMPTY") return null;

  const torsoGeo =
    effectiveStatus === "PAIN_DISTRESS"
      ? CHAR_GEOS.torsoClutching
      : holdingPhone
        ? CHAR_GEOS.torsoPhone
        : CHAR_GEOS.torsoWithRestingArms;

  return (
    <group position={[coords[0], 0, coords[1]]}>
      <group ref={upperRef} position={[0, 0.59, -0.02]}>
        <mesh geometry={torsoGeo}>
          <meshLambertMaterial color={shirtColor} />
        </mesh>

        {holdingPhone && (
          <mesh position={[0, 0.23, 0.34]} rotation={[-0.78, 0, 0]}>
            <boxGeometry args={[0.085, 0.145, 0.014]} />
            <meshBasicMaterial color="#7DD3FC" />
          </mesh>
        )}

        <group ref={headRef} position={[0, 0.52, 0.01]}>
          <mesh geometry={headGeo}>
            <meshLambertMaterial vertexColors />
          </mesh>
        </group>
      </group>
    </group>
  );
});

/** Single InstancedMesh for ALL 8 Holographic AI Posture/Face Overlays (16 draw calls -> 1!) */
function InstancedHoloOverlays({
  seats,
  heroDemoPhase,
}: {
  seats: SeatState[];
  heroDemoPhase?: HeroDemoPhase;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const rollRef = useRef<number[]>(new Array(8).fill(0));
  const pitchRef = useRef<number[]>(new Array(8).fill(0));

  useEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    const ids = Object.keys(SEAT_COORDS);
    ids.forEach((id, i) => {
      const seat = seats.find((s) => s.id === id);
      const effectiveStatus =
        id === "A4" && heroDemoPhase
          ? heroDemoPhase === "calm"
            ? "SAFE"
            : "CRITICAL_FAINT"
          : seat?.status ?? "SAFE";
      const holdingPhone = seat?.postureContext === "LOOKING_DOWN_PHONE" && effectiveStatus === "SAFE";
      const hex =
        effectiveStatus === "CRITICAL_FAINT" ? "#FF3B5C" : holdingPhone ? "#10B981" : "#00E5FF";
      inst.setColorAt(i, col.set(hex));
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [seats, heroDemoPhase, col]);

  useFrame((state, delta) => {
    const inst = meshRef.current;
    if (!inst) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const ids = Object.keys(SEAT_COORDS);

    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const coords = SEAT_COORDS[id];
      const seat = seats.find((s) => s.id === id);
      if (!seat || seat.status === "EMPTY") {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const effectiveStatus =
        id === "A4" && heroDemoPhase
          ? heroDemoPhase === "calm"
            ? "SAFE"
            : "CRITICAL_FAINT"
          : seat.status;
      const holdingPhone = seat.postureContext === "LOOKING_DOWN_PHONE" && effectiveStatus === "SAFE";

      let targetRoll = 0;
      let targetPitch = 0;
      if (effectiveStatus === "CRITICAL_FAINT") {
        targetRoll = -0.36;
        targetPitch = 0.28;
      } else if (effectiveStatus === "PAIN_DISTRESS") {
        targetPitch = 0.18 + Math.sin(t * 4.5) * 0.025;
      } else if (effectiveStatus === "SLEEPING_WARNING") {
        targetPitch = 0.06 + Math.sin(t * 1.3) * 0.015;
      } else if (holdingPhone) {
        targetPitch = 0.08;
      } else {
        targetPitch = Math.sin(t * 1.5 + i) * 0.014;
      }

      rollRef.current[i] = THREE.MathUtils.damp(rollRef.current[i], targetRoll, 5, dt);
      pitchRef.current[i] = THREE.MathUtils.damp(pitchRef.current[i], targetPitch, 5, dt);

      dummy.position.set(coords[0], 0.59, coords[1] - 0.02);
      dummy.rotation.set(pitchRef.current[i], 0, rollRef.current[i]);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[CHAR_GEOS.holoFull, undefined, 8]}>
      <meshBasicMaterial color="#FFFFFF" wireframe transparent opacity={0.76} depthWrite={false} />
    </instancedMesh>
  );
}

/** Articulated Standing Frontdesk Triage Nurse (1 single draw call!) */
function FrontdeskNurse() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.7) * 0.12;
    }
  });
  return (
    <group ref={ref} position={[FRONTDESK_STATION.nurseX, 0, FRONTDESK_STATION.nurseZ]}>
      <mesh geometry={CHAR_GEOS.frontdeskNurse}>
        <meshLambertMaterial vertexColors />
      </mesh>
    </group>
  );
}

/** Striding Rapid-Response Nurse Runner (5 draw calls total, smooth arm/leg stride!) */
function DispatchedNurseRunner({
  dispatch,
  loopDurationSec = 9.0,
}: {
  dispatch: DispatchAnimation;
  loopDurationSec?: number;
}) {
  const runnerRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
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
        <mesh geometry={CHAR_GEOS.runnerUpper}>
          <meshLambertMaterial vertexColors />
        </mesh>
        <mesh ref={leftLegRef} position={[-0.08, 0.44, 0]} geometry={CHAR_GEOS.runnerLeg}>
          <meshLambertMaterial color="#0F766E" />
        </mesh>
        <mesh ref={rightLegRef} position={[0.08, 0.44, 0]} geometry={CHAR_GEOS.runnerLeg}>
          <meshLambertMaterial color="#0F766E" />
        </mesh>
        <mesh ref={leftArmRef} position={[-0.18, 1.32, 0]} geometry={CHAR_GEOS.runnerArm}>
          <meshLambertMaterial vertexColors />
        </mesh>
        <mesh ref={rightArmRef} position={[0.18, 1.32, 0]} geometry={CHAR_GEOS.runnerArm}>
          <meshLambertMaterial vertexColors />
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
      <FrontdeskNurse />
      <InstancedPatientBases seats={seats} contactShadowTex={contactShadowTex} />
      {seats.map((seat, idx) => (
        <SeatedPatientUpper
          key={seat.id}
          seat={seat}
          idx={idx}
          heroDemoPhase={heroDemoPhase}
        />
      ))}
      {showAiDetection && <InstancedHoloOverlays seats={seats} heroDemoPhase={heroDemoPhase} />}
      {activeDispatches.map((d) => (
        <DispatchedNurseRunner key={d.id} dispatch={d} />
      ))}
      {heroDemoDispatch && (
        <DispatchedNurseRunner dispatch={heroDemoDispatch} loopDurationSec={4.2} />
      )}
    </group>
  );
}
