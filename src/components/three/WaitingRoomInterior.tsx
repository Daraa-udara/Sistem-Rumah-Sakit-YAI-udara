"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";

/**
 * Shared 1 unit = 1 meter spatial layout constants for the Bright Clinical 3D Hospital Waiting Room.
 * - Zone A (Cardiology Priority): Seats A1–A4 (left wing)
 * - Zone B (General Observation): Seats B1–B4 (right wing)
 * - Frontdesk / Nurse Triage Console: back-left
 * - Emergency / Doctor Room Entrance: back-right
 */
export const SEAT_COORDS: Record<string, [number, number]> = {
  A1: [-4.1, -1.5],
  A2: [-1.85, -1.5],
  A3: [-4.1, 1.55],
  A4: [-1.85, 1.55],
  B1: [1.85, -1.5],
  B2: [4.1, -1.5],
  B3: [1.85, 1.55],
  B4: [4.1, 1.55],
};

export const FRONTDESK_STATION = {
  x: -3.0,
  z: -4.1,
  width: 2.8,
  depth: 0.72,
  height: 1.02,
  nurseX: -3.0,
  nurseZ: -4.8,
  consoleX: -2.8,
  consoleZ: -4.05,
} as const;

export const DOCTOR_DOOR = {
  x: 3.1,
  z: -5.22,
  width: 2.4,
  height: 2.55,
} as const;

function createClinicalFloorTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#F4F7FB";
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural tile sheen variation
  ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Crisp light ceramic tile seams
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CutawayRoof({ open }: { open: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const matRefs = useRef<THREE.MeshStandardMaterial[]>([]);
  const opacityRef = useRef(open ? 0 : 1);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const targetY = open ? 8.2 : 0;
    const targetOpacity = open ? 0 : 1;
    if (groupRef.current) {
      groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, targetY, 4.4, dt);
      groupRef.current.visible = opacityRef.current > 0.02;
    }
    opacityRef.current = THREE.MathUtils.damp(opacityRef.current, targetOpacity, 5.2, dt);
    for (const m of matRefs.current) {
      if (m) {
        m.opacity = opacityRef.current;
        m.transparent = opacityRef.current < 0.99;
      }
    }
  });

  const reg = (idx: number) => (m: THREE.MeshStandardMaterial | null) => {
    if (m) matRefs.current[idx] = m;
  };

  return (
    <group ref={groupRef}>
      <mesh position={[0, 3.9, -0.2]} receiveShadow>
        <boxGeometry args={[13.2, 0.3, 11.1]} />
        <meshStandardMaterial ref={reg(0)} color="#E2E8F0" roughness={0.5} metalness={0.15} />
      </mesh>
      {/* Clean Clinical Blue Roof Fascia Strip */}
      <mesh position={[0, 3.85, 5.4]}>
        <boxGeometry args={[13.2, 0.14, 0.12]} />
        <meshStandardMaterial ref={reg(1)} color="#0284C7" roughness={0.35} />
      </mesh>
      {/* Roof Medical Cross Sign */}
      <mesh position={[3.1, 4.12, 4.2]}>
        <boxGeometry args={[1.4, 0.08, 0.38]} />
        <meshStandardMaterial ref={reg(2)} color="#E11D48" roughness={0.35} />
      </mesh>
      <mesh position={[3.1, 4.12, 4.2]}>
        <boxGeometry args={[0.38, 0.08, 1.4]} />
        <meshStandardMaterial ref={reg(3)} color="#E11D48" roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Wall-Mounted Smart CCTV Camera with Subtle Translucent FOV Cone */
function SmartCctvCamera({
  position,
  rotationY,
}: {
  position: [number, number, number];
  rotationY: number;
}) {
  const coneMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    if (coneMatRef.current) {
      coneMatRef.current.opacity = 0.06 + Math.sin(state.clock.elapsedTime * 2.0) * 0.015;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Mount bracket */}
      <mesh>
        <boxGeometry args={[0.14, 0.14, 0.18]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.45} roughness={0.35} />
      </mesh>
      {/* Camera housing */}
      <group position={[0, -0.04, 0.18]} rotation={[0.45, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.2, 0.14, 0.34]} />
          <meshStandardMaterial color="#F8FAFC" metalness={0.2} roughness={0.3} />
        </mesh>
        {/* Lens ring */}
        <mesh position={[0, 0, 0.18]}>
          <cylinderGeometry args={[0.055, 0.055, 0.03, 14]} />
          <meshStandardMaterial color="#0284C7" roughness={0.25} />
        </mesh>
        {/* Subtle Clinical Field-of-View Cone */}
        <mesh position={[0, 0, 2.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1.65, 4.3, 24, 1, true]} />
          <meshBasicMaterial
            ref={coneMatRef}
            color="#0284C7"
            transparent
            opacity={0.06}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Clean Ergonomic Hospital Waiting Seat with Status Base Trim */
function WaitingSeatMesh({
  seatId,
  x,
  z,
  hex,
}: {
  seatId: string;
  x: number;
  z: number;
  hex: string;
}) {
  return (
    <group position={[x, 0, z]}>
      {/* Light aluminum pedestal base */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[0.92, 0.08, 0.84]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.35} roughness={0.35} />
      </mesh>
      {/* Clean Status Base Accent Trim */}
      <mesh position={[0, 0.085, 0]}>
        <boxGeometry args={[0.95, 0.025, 0.87]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={0.35}
          roughness={0.3}
        />
      </mesh>
      {/* Support column */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.11, 0.14, 0.32, 10]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Contoured ergonomic seat cushion */}
      <mesh position={[0, 0.43, 0.03]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.11, 0.72]} />
        <meshStandardMaterial color="#DBEAFE" roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, 0.82, -0.3]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.84, 0.68, 0.1]} />
        <meshStandardMaterial color="#EFF6FF" roughness={0.5} metalness={0.05} />
      </mesh>
      {/* Backrest Status Rim Accent */}
      <mesh position={[0, 1.15, -0.34]}>
        <boxGeometry args={[0.78, 0.035, 0.04]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={0.35}
          roughness={0.3}
        />
      </mesh>
      {/* Side Armrests */}
      <mesh position={[-0.44, 0.62, 0.02]}>
        <boxGeometry args={[0.07, 0.06, 0.64]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.35} roughness={0.35} />
      </mesh>
      <mesh position={[0.44, 0.62, 0.02]}>
        <boxGeometry args={[0.07, 0.06, 0.64]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.35} roughness={0.35} />
      </mesh>
      {/* Seat Bay Floor Marker Bar */}
      <mesh position={[0, 0.015, 0.56]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.52, 0.06]} />
        <meshBasicMaterial color={hex} />
      </mesh>
      <group name={`seat-${seatId}`} />
    </group>
  );
}

/** Clean Bright Frontdesk / Nurse Triage Console */
function FrontdeskTriageConsole() {
  const { x, z, width, depth, height } = FRONTDESK_STATION;
  return (
    <group>
      {/* Main white architectural reception counter */}
      <mesh position={[x, height / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#FFFFFF" metalness={0.08} roughness={0.35} />
      </mesh>
      {/* Subtle Clinical Blue Front Accent Strips */}
      <mesh position={[x, 0.14, z + depth / 2 + 0.015]}>
        <boxGeometry args={[width - 0.12, 0.045, 0.03]} />
        <meshStandardMaterial color="#0284C7" roughness={0.3} />
      </mesh>
      <mesh position={[x, height - 0.06, z + depth / 2 + 0.015]}>
        <boxGeometry args={[width - 0.12, 0.045, 0.03]} />
        <meshStandardMaterial color="#38BDF8" roughness={0.3} />
      </mesh>
      {/* Counter surface ledge */}
      <mesh position={[x, height + 0.025, z]}>
        <boxGeometry args={[width + 0.12, 0.05, depth + 0.1]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.15} roughness={0.28} />
      </mesh>
      {/* Dual Clinical Telemetry Screens */}
      {[-0.65, 0.55].map((dx, i) => (
        <group key={i} position={[x + dx, height + 0.24, z - 0.05]} rotation={[0.22, i === 0 ? 0.18 : -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.68, 0.4, 0.03]} />
            <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, -0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial color={i === 0 ? "#0EA5E9" : "#10B981"} />
          </mesh>
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial color={i === 0 ? "#BAE6FD" : "#D1FAE5"} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Emergency / Doctor Room Entrance with Crisp Medical Signage */
function EmergencyDoctorEntrance() {
  const { x, z, width, height } = DOCTOR_DOOR;
  return (
    <group position={[x, 0, z]}>
      {/* Aluminum Door Frame */}
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width + 0.28, height + 0.16, 0.24]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.35} roughness={0.32} />
      </mesh>
      {/* Frosted Clinical Glass Double Doors */}
      <mesh position={[-width * 0.24, height / 2 - 0.04, 0.06]}>
        <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
        <meshStandardMaterial color="#FFE4E6" roughness={0.22} metalness={0.1} />
      </mesh>
      <mesh position={[width * 0.24, height / 2 - 0.04, 0.06]}>
        <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
        <meshStandardMaterial color="#FFE4E6" roughness={0.22} metalness={0.1} />
      </mesh>
      {/* Emergency Header Sign Bar */}
      <mesh position={[0, height + 0.34, 0.12]}>
        <boxGeometry args={[width + 0.4, 0.34, 0.12]} />
        <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.35} roughness={0.3} />
      </mesh>
      {/* Crisp White Medical Cross */}
      <mesh position={[0, height + 0.34, 0.19]}>
        <boxGeometry args={[0.24, 0.07, 0.02]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh position={[0, height + 0.34, 0.19]}>
        <boxGeometry args={[0.07, 0.24, 0.02]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      {/* Side Frame Accent Strips */}
      <mesh position={[-width / 2 - 0.14, height / 2, 0.13]}>
        <boxGeometry args={[0.045, height, 0.04]} />
        <meshStandardMaterial color="#E11D48" roughness={0.35} />
      </mesh>
      <mesh position={[width / 2 + 0.14, height / 2, 0.13]}>
        <boxGeometry args={[0.045, height, 0.04]} />
        <meshStandardMaterial color="#E11D48" roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Clean Clinical Floor Guidance Strips leading from Waiting Bays to Doctor Door */
function ClinicalFloorPathways() {
  return (
    <group position={[0, 0.012, 0]}>
      {/* Main Central Emergency Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.2]}>
        <planeGeometry args={[0.14, 7.6]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>
      {/* Soft Halo under Central Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0.2]}>
        <planeGeometry args={[0.34, 7.8]} />
        <meshBasicMaterial color="#BAE6FD" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Connector Corridor from Center Spine -> Emergency / Doctor Door */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.55, 0, -3.55]}>
        <planeGeometry args={[3.24, 0.14]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, 0, -4.3]}>
        <planeGeometry args={[0.16, 1.6]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>
      {/* Entry Pad at Doctor Bay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, -0.002, -4.65]}>
        <planeGeometry args={[2.5, 0.9]} />
        <meshBasicMaterial color="#FECDD3" transparent opacity={0.6} depthWrite={false} />
      </mesh>

      {/* Connector from Frontdesk -> Center Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, 0, -3.25]}>
        <planeGeometry args={[3.0, 0.1]} />
        <meshBasicMaterial color="#7C3AED" />
      </mesh>
    </group>
  );
}

export default function WaitingRoomInterior({ roofOpen }: { roofOpen: boolean }) {
  const seats = useWardStore((s) => s.seats);
  const floorTex = useMemo(() => createClinicalFloorTexture(), []);

  useEffect(() => {
    return () => {
      floorTex?.dispose();
    };
  }, [floorTex]);

  return (
    <group>
      {/* Outer Architectural Base Plinth */}
      <mesh position={[0, -0.18, -0.15]} receiveShadow>
        <boxGeometry args={[14.2, 0.34, 12.2]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.1} roughness={0.6} />
      </mesh>

      {/* Main Bright Ceramic Hospital Floor */}
      <mesh position={[0, 0, -0.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13.0, 10.8]} />
        <meshStandardMaterial
          map={floorTex}
          color="#FFFFFF"
          roughness={0.42}
          metalness={0.08}
        />
      </mesh>

      {/* Clean Perimeter Floor Trim */}
      <mesh position={[0, 0.014, 5.22]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.0, 0.07]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>

      {/* Back Architectural Wall (Clean Bright Clinical White) */}
      <mesh position={[0, 1.88, -5.42]} receiveShadow>
        <boxGeometry args={[13.2, 3.76, 0.22]} />
        <meshStandardMaterial color="#F8FAFC" metalness={0.05} roughness={0.48} />
      </mesh>
      {/* Clean Horizontal Wall Trim Accent */}
      <mesh position={[-3.0, 3.15, -5.29]}>
        <boxGeometry args={[5.4, 0.055, 0.04]} />
        <meshStandardMaterial color="#0284C7" roughness={0.35} />
      </mesh>

      {/* Left & Right Translucent Architectural Glass Side Walls */}
      <mesh position={[-6.46, 1.88, -0.15]}>
        <boxGeometry args={[0.16, 3.76, 10.8]} />
        <meshStandardMaterial
          color="#E0F2FE"
          metalness={0.1}
          roughness={0.22}
          transparent
          opacity={0.42}
        />
      </mesh>
      <mesh position={[6.46, 1.88, -0.15]}>
        <boxGeometry args={[0.16, 3.76, 10.8]} />
        <meshStandardMaterial
          color="#E0F2FE"
          metalness={0.1}
          roughness={0.22}
          transparent
          opacity={0.42}
        />
      </mesh>

      {/* Floor Guidance Pathways */}
      <ClinicalFloorPathways />

      {/* Frontdesk Triage Console */}
      <FrontdeskTriageConsole />

      {/* Emergency / Doctor Room Entrance */}
      <EmergencyDoctorEntrance />

      {/* Wall-Mounted Smart CCTV Cameras */}
      <SmartCctvCamera position={[-6.2, 3.15, -4.2]} rotationY={Math.PI * 0.22} />
      <SmartCctvCamera position={[6.2, 3.15, -4.2]} rotationY={-Math.PI * 0.22} />
      <SmartCctvCamera position={[-6.2, 3.15, 4.1]} rotationY={Math.PI * 0.78} />
      <SmartCctvCamera position={[6.2, 3.15, 4.1]} rotationY={-Math.PI * 0.78} />

      {/* All 8 Waiting Room Seats (A1–A4, B1–B4) */}
      {seats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const meta = getStatusMeta(seat.status);
        return (
          <WaitingSeatMesh
            key={seat.id}
            seatId={seat.id}
            x={coords[0]}
            z={coords[1]}
            hex={meta.hex}
          />
        );
      })}

      {/* Detachable Cutaway Roof */}
      <CutawayRoof open={roofOpen} />
    </group>
  );
}
