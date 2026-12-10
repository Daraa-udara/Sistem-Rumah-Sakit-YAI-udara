"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";

/**
 * Shared 1 unit = 1 meter spatial layout constants for the High-Neon 3D Hospital Waiting Room.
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

function createCyberFloorTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#060C1A";
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic ceramic sheen variation
  ctx.fillStyle = "rgba(0, 240, 255, 0.025)";
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Crisp glowing cyber grid seams
  ctx.strokeStyle = "rgba(0, 240, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  ctx.strokeStyle = "rgba(0, 240, 255, 0.09)";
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
        <meshStandardMaterial ref={reg(0)} color="#081124" roughness={0.45} metalness={0.5} />
      </mesh>
      {/* Glowing Neon Cyan Roof Fascia Strip */}
      <mesh position={[0, 3.85, 5.4]}>
        <boxGeometry args={[13.2, 0.14, 0.12]} />
        <meshStandardMaterial
          ref={reg(1)}
          color="#00F0FF"
          emissive="#00F0FF"
          emissiveIntensity={2.1}
          toneMapped={false}
        />
      </mesh>
      {/* Roof Medical Cross Beacon */}
      <mesh position={[3.1, 4.12, 4.2]}>
        <boxGeometry args={[1.4, 0.08, 0.38]} />
        <meshStandardMaterial
          ref={reg(2)}
          color="#FF0055"
          emissive="#FF0055"
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[3.1, 4.12, 4.2]}>
        <boxGeometry args={[0.38, 0.08, 1.4]} />
        <meshStandardMaterial
          ref={reg(3)}
          color="#FF0055"
          emissive="#FF0055"
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Wall-Mounted Smart CCTV Camera with Translucent Neon Cyan Field-of-View Laser Cone */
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
      coneMatRef.current.opacity = 0.065 + Math.sin(state.clock.elapsedTime * 2.2) * 0.02;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Mount bracket */}
      <mesh>
        <boxGeometry args={[0.14, 0.14, 0.18]} />
        <meshStandardMaterial color="#12213C" metalness={0.75} roughness={0.3} />
      </mesh>
      {/* Camera housing */}
      <group position={[0, -0.04, 0.18]} rotation={[0.45, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.2, 0.14, 0.34]} />
          <meshStandardMaterial color="#0A1428" metalness={0.65} roughness={0.28} />
        </mesh>
        {/* Glowing neon lens ring */}
        <mesh position={[0, 0, 0.18]}>
          <cylinderGeometry args={[0.055, 0.055, 0.03, 14]} />
          <meshStandardMaterial
            color="#00F0FF"
            emissive="#00F0FF"
            emissiveIntensity={2.4}
            toneMapped={false}
          />
        </mesh>
        {/* Translucent Neon CCTV Field-of-View Laser Cone */}
        <mesh position={[0, 0, 2.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1.65, 4.3, 24, 1, true]} />
          <meshBasicMaterial
            ref={coneMatRef}
            color="#00F0FF"
            transparent
            opacity={0.075}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Sleek Futuristic Waiting Seat with Under-Seat Emissive Status LED Trim */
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
      {/* Futuristic metallic pedestal base */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[0.92, 0.08, 0.84]} />
        <meshStandardMaterial color="#0D1930" metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Glowing Under-Seat Status LED Trim */}
      <mesh position={[0, 0.085, 0]}>
        <boxGeometry args={[0.96, 0.025, 0.88]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>
      {/* Support column */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.11, 0.14, 0.32, 10]} />
        <meshStandardMaterial color="#182C4F" metalness={0.8} roughness={0.25} />
      </mesh>
      {/* Contoured ergonomic seat cushion */}
      <mesh position={[0, 0.43, 0.03]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.11, 0.72]} />
        <meshStandardMaterial color="#10203E" roughness={0.42} metalness={0.25} />
      </mesh>
      {/* Backrest (oriented toward -Z so patients face Frontdesk / Camera / Center) */}
      <mesh position={[0, 0.82, -0.3]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.84, 0.68, 0.1]} />
        <meshStandardMaterial color="#132648" roughness={0.38} metalness={0.3} />
      </mesh>
      {/* Glowing Backrest Rim Accent */}
      <mesh position={[0, 1.15, -0.34]}>
        <boxGeometry args={[0.78, 0.03, 0.04]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={2.0}
          toneMapped={false}
        />
      </mesh>
      {/* Side Armrests */}
      <mesh position={[-0.44, 0.62, 0.02]}>
        <boxGeometry args={[0.07, 0.06, 0.64]} />
        <meshStandardMaterial color="#1E355E" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.44, 0.62, 0.02]}>
        <boxGeometry args={[0.07, 0.06, 0.64]} />
        <meshStandardMaterial color="#1E355E" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Subtle Seat Bay Marker Light Bar */}
      <mesh position={[0, 0.015, 0.56]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.52, 0.06]} />
        <meshBasicMaterial color={hex} toneMapped={false} />
      </mesh>
      <group name={`seat-${seatId}`} />
    </group>
  );
}

/** Neon-Lit Frontdesk / Nurse Triage Console */
function FrontdeskTriageConsole() {
  const { x, z, width, depth, height } = FRONTDESK_STATION;
  return (
    <group>
      {/* Main obsidian metallic counter */}
      <mesh position={[x, height / 2, z]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#0A152B" metalness={0.62} roughness={0.3} />
      </mesh>
      {/* Glowing Neon Cyan Front Accent Strips */}
      <mesh position={[x, 0.14, z + depth / 2 + 0.015]}>
        <boxGeometry args={[width - 0.12, 0.045, 0.03]} />
        <meshStandardMaterial
          color="#00F0FF"
          emissive="#00F0FF"
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[x, height - 0.06, z + depth / 2 + 0.015]}>
        <boxGeometry args={[width - 0.12, 0.045, 0.03]} />
        <meshStandardMaterial
          color="#B537F2"
          emissive="#B537F2"
          emissiveIntensity={2.0}
          toneMapped={false}
        />
      </mesh>
      {/* Glass counter surface ledge */}
      <mesh position={[x, height + 0.025, z]}>
        <boxGeometry args={[width + 0.12, 0.05, depth + 0.1]} />
        <meshStandardMaterial color="#13294B" metalness={0.4} roughness={0.18} />
      </mesh>
      {/* Dual Holographic Telemetry Screens */}
      {[-0.65, 0.55].map((dx, i) => (
        <group key={i} position={[x + dx, height + 0.24, z - 0.05]} rotation={[0.22, i === 0 ? 0.18 : -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.68, 0.4, 0.03]} />
            <meshStandardMaterial color="#050C1C" metalness={0.7} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, -0.02]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial
              color={i === 0 ? "#00F0FF" : "#00FF9D"}
              toneMapped={false}
            />
          </mesh>
          {/* Floating neon border glow behind screen */}
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial
              color={i === 0 ? "#00F0FF" : "#B537F2"}
              transparent
              opacity={0.32}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Emergency / Doctor Room Entrance with Glowing Crimson Signage */
function EmergencyDoctorEntrance() {
  const { x, z, width, height } = DOCTOR_DOOR;
  return (
    <group position={[x, 0, z]}>
      {/* Titanium Door Frame */}
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width + 0.28, height + 0.16, 0.24]} />
        <meshStandardMaterial color="#0F1C34" metalness={0.75} roughness={0.28} />
      </mesh>
      {/* Frosted Glowing Glass Double Doors */}
      <mesh position={[-width * 0.24, height / 2 - 0.04, 0.06]}>
        <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
        <meshStandardMaterial
          color="#1D0B1D"
          emissive="#FF0055"
          emissiveIntensity={0.32}
          roughness={0.18}
          metalness={0.35}
        />
      </mesh>
      <mesh position={[width * 0.24, height / 2 - 0.04, 0.06]}>
        <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
        <meshStandardMaterial
          color="#1D0B1D"
          emissive="#FF0055"
          emissiveIntensity={0.32}
          roughness={0.18}
          metalness={0.35}
        />
      </mesh>
      {/* Luminous Emergency Header Sign Bar */}
      <mesh position={[0, height + 0.34, 0.12]}>
        <boxGeometry args={[width + 0.4, 0.34, 0.12]} />
        <meshStandardMaterial
          color="#FF0055"
          emissive="#FF0055"
          emissiveIntensity={2.6}
          toneMapped={false}
        />
      </mesh>
      {/* Glowing White Medical Cross */}
      <mesh position={[0, height + 0.34, 0.19]}>
        <boxGeometry args={[0.24, 0.07, 0.02]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      <mesh position={[0, height + 0.34, 0.19]}>
        <boxGeometry args={[0.07, 0.24, 0.02]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
      </mesh>
      {/* Side Neon Frame Strips */}
      <mesh position={[-width / 2 - 0.14, height / 2, 0.13]}>
        <boxGeometry args={[0.045, height, 0.04]} />
        <meshStandardMaterial
          color="#FF0055"
          emissive="#FF0055"
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[width / 2 + 0.14, height / 2, 0.13]}>
        <boxGeometry args={[0.045, height, 0.04]} />
        <meshStandardMaterial
          color="#FF0055"
          emissive="#FF0055"
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Illuminated Neon Floor Guidance Strips leading from Waiting Bays to Doctor Door */
function NeonFloorPathways() {
  return (
    <group position={[0, 0.012, 0]}>
      {/* Main Central Emergency Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.2]}>
        <planeGeometry args={[0.14, 7.6]} />
        <meshBasicMaterial color="#00F0FF" toneMapped={false} />
      </mesh>
      {/* Additive Bloom Halo under Central Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0.2]}>
        <planeGeometry args={[0.46, 7.8]} />
        <meshBasicMaterial
          color="#00F0FF"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Connector Corridor from Center Spine -> Emergency / Doctor Door */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.55, 0, -3.55]}>
        <planeGeometry args={[3.24, 0.14]} />
        <meshBasicMaterial color="#FF0055" toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, 0, -4.3]}>
        <planeGeometry args={[0.16, 1.6]} />
        <meshBasicMaterial color="#FF0055" toneMapped={false} />
      </mesh>
      {/* Additive Crimson Glow around Doctor Bay Entry */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, -0.002, -4.65]}>
        <planeGeometry args={[2.5, 0.9]} />
        <meshBasicMaterial
          color="#FF0055"
          transparent
          opacity={0.26}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Connector from Frontdesk -> Center Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, 0, -3.25]}>
        <planeGeometry args={[3.0, 0.1]} />
        <meshBasicMaterial color="#B537F2" toneMapped={false} />
      </mesh>
    </group>
  );
}

export default function WaitingRoomInterior({ roofOpen }: { roofOpen: boolean }) {
  const seats = useWardStore((s) => s.seats);
  const floorTex = useMemo(() => createCyberFloorTexture(), []);

  useEffect(() => {
    return () => {
      floorTex?.dispose();
    };
  }, [floorTex]);

  return (
    <group>
      {/* Outer Dark Architectural Base Plinth */}
      <mesh position={[0, -0.18, -0.15]} receiveShadow>
        <boxGeometry args={[14.2, 0.34, 12.2]} />
        <meshStandardMaterial color="#040812" metalness={0.5} roughness={0.55} />
      </mesh>

      {/* Main Glossy Obsidian Cyber Floor */}
      <mesh position={[0, 0, -0.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13.0, 10.8]} />
        <meshStandardMaterial
          map={floorTex}
          color="#FFFFFF"
          roughness={0.26}
          metalness={0.38}
        />
      </mesh>

      {/* Glowing Outer Perimeter Floor Strip */}
      <mesh position={[0, 0.014, 5.22]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.0, 0.07]} />
        <meshBasicMaterial color="#00F0FF" toneMapped={false} />
      </mesh>

      {/* Back Architectural Wall (Obsidian Glass-Metal) */}
      <mesh position={[0, 1.88, -5.42]} receiveShadow>
        <boxGeometry args={[13.2, 3.76, 0.22]} />
        <meshStandardMaterial color="#071022" metalness={0.5} roughness={0.38} />
      </mesh>
      {/* Glowing Horizontal Wall Neon Accent */}
      <mesh position={[-3.0, 3.15, -5.29]}>
        <boxGeometry args={[5.4, 0.055, 0.04]} />
        <meshStandardMaterial
          color="#00F0FF"
          emissive="#00F0FF"
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>

      {/* Left & Right Translucent Cyber-Glass Side Walls */}
      <mesh position={[-6.46, 1.88, -0.15]}>
        <boxGeometry args={[0.16, 3.76, 10.8]} />
        <meshStandardMaterial
          color="#09162D"
          metalness={0.4}
          roughness={0.22}
          transparent
          opacity={0.75}
        />
      </mesh>
      <mesh position={[6.46, 1.88, -0.15]}>
        <boxGeometry args={[0.16, 3.76, 10.8]} />
        <meshStandardMaterial
          color="#09162D"
          metalness={0.4}
          roughness={0.22}
          transparent
          opacity={0.75}
        />
      </mesh>

      {/* Illuminated Floor Guidance Pathways */}
      <NeonFloorPathways />

      {/* Neon-Lit Frontdesk Triage Console */}
      <FrontdeskTriageConsole />

      {/* Emergency / Doctor Room Entrance */}
      <EmergencyDoctorEntrance />

      {/* Wall-Mounted Smart CCTV Cameras with Translucent Neon FOV Laser Cones */}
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
