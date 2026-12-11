"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/** Procedural architectural window-facade texture for surrounding city buildings */
function createBuildingFacadeTexture(
  wallColor: string,
  windowColor: string,
  litColor: string,
  cols = 6,
  rows = 8,
): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal concrete floor bands
  const rowH = h / rows;
  const colW = w / cols;
  ctx.fillStyle = "rgba(15, 23, 42, 0.06)";
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * rowH, w, 3);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const padX = colW * 0.18;
      const padY = rowH * 0.22;
      const isLit = (r * 7 + c * 13) % 5 === 0;
      ctx.fillStyle = isLit ? litColor : windowColor;
      ctx.fillRect(
        c * colW + padX,
        r * rowH + padY,
        colW - padX * 2,
        rowH - padY * 1.7,
      );
      // Window reflection highlight
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fillRect(
        c * colW + padX,
        r * rowH + padY,
        (colW - padX * 2) * 0.35,
        (rowH - padY * 1.7) * 0.45,
      );
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural asphalt road texture with crisp lane markings */
function createRoadTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // Clean sunlit city asphalt
  ctx.fillStyle = "#475569";
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt surface aggregate
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  for (let i = 0; i < 650; i++) {
    const rx = (i * 73) % w;
    const ry = (i * 137) % h;
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Outer white road shoulder lines
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(0, 12, w, 6);
  ctx.fillRect(0, h - 18, w, 6);

  // Dashed amber-white center lane divider
  ctx.fillStyle = "#FDE68A";
  for (let x = 20; x < w; x += 84) {
    ctx.fillRect(x, h / 2 - 4, 44, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(9, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural roadside Hospital Monument Sign ("AEGISMED HOSPITAL · 24/7 ER") */
function createMonumentSignTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 512, 256);

  // Top medical blue header bar
  ctx.fillStyle = "#0284C7";
  ctx.fillRect(0, 0, 512, 76);

  // Red cross badge
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(28, 102, 54, 54);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(49, 111, 12, 36);
  ctx.fillRect(37, 123, 36, 12);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 28px system-ui, sans-serif";
  ctx.fillText("AEGISMED MEDICAL CENTER", 32, 48);

  ctx.fillStyle = "#0F172A";
  ctx.font = "800 34px system-ui, sans-serif";
  ctx.fillText("EMERGENCY & TRIAGE", 100, 134);

  ctx.fillStyle = "#059669";
  ctx.font = "700 22px ui-monospace, monospace";
  ctx.fillText("AI PATIENT-SAFETY PAVILION · 24/7", 100, 174);

  ctx.fillStyle = "#E11D48";
  ctx.fillRect(0, 232, 512, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Stylized lush campus tree */
function CampusTree({
  position,
  scale = 1,
  tint = "#4D9A6A",
}: {
  position: [number, number, number];
  scale?: number;
  tint?: string;
}) {
  return (
    <group position={position} scale={scale}>
      {/* Trunk */}
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.16, 1.45, 7]} />
        <meshStandardMaterial color="#8B6B4F" roughness={0.85} />
      </mesh>
      {/* Layered soft rounded foliage canopy */}
      <mesh position={[0, 1.95, 0]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial color={tint} roughness={0.78} />
      </mesh>
      <mesh position={[0.45, 1.65, 0.28]} castShadow>
        <dodecahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial color="#5DAE7B" roughness={0.78} />
      </mesh>
      <mesh position={[-0.42, 1.72, -0.25]} castShadow>
        <dodecahedronGeometry args={[0.58, 1]} />
        <meshStandardMaterial color="#3F875B" roughness={0.78} />
      </mesh>
    </group>
  );
}

/** Modern city streetlamp pole */
function StreetLamp({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.085, 4.4, 8]} />
        <meshStandardMaterial color="#64748B" metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.36, 8]} />
        <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Lamp arm */}
      <mesh position={[0.45, 4.35, 0]} rotation={[0, 0, -0.1]}>
        <boxGeometry args={[0.95, 0.06, 0.08]} />
        <meshStandardMaterial color="#64748B" metalness={0.55} roughness={0.35} />
      </mesh>
      {/* LED lamp head */}
      <mesh position={[0.88, 4.28, 0]}>
        <boxGeometry args={[0.36, 0.08, 0.2]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh position={[0.88, 4.23, 0]}>
        <boxGeometry args={[0.28, 0.02, 0.14]} />
        <meshStandardMaterial color="#FEF9C3" emissive="#FEF08A" emissiveIntensity={0.7} />
      </mesh>
    </group>
  );
}

/** Detailed Procedural 3D Hospital Ambulance parked under the Emergency Porte-Cochere */
function HospitalAmbulance({
  position,
  rotationY = Math.PI / 2,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const redLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const blueLightRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const flash = Math.sin(t * 7.5) > 0;
    if (redLightRef.current) redLightRef.current.emissiveIntensity = flash ? 1.8 : 0.25;
    if (blueLightRef.current) blueLightRef.current.emissiveIntensity = flash ? 0.25 : 1.8;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Main medical box module */}
      <mesh position={[0, 1.18, -0.45]} castShadow receiveShadow>
        <boxGeometry args={[1.95, 1.56, 2.75]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.28} metalness={0.12} />
      </mesh>
      {/* Red reflective ambulance stripe around module */}
      <mesh position={[0, 0.92, -0.45]}>
        <boxGeometry args={[1.98, 0.24, 2.77]} />
        <meshStandardMaterial color="#E11D48" roughness={0.35} />
      </mesh>
      {/* Medical Crosses on both sides */}
      {[-0.99, 0.99].map((sx, idx) => (
        <group key={idx} position={[sx, 1.45, -0.5]}>
          <mesh>
            <boxGeometry args={[0.02, 0.42, 0.14]} />
            <meshStandardMaterial color="#E11D48" roughness={0.35} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.02, 0.14, 0.42]} />
            <meshStandardMaterial color="#E11D48" roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* Front Cab */}
      <mesh position={[0, 0.98, 1.38]} castShadow receiveShadow>
        <boxGeometry args={[1.82, 1.16, 1.1]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.28} metalness={0.15} />
      </mesh>
      {/* Front Hood */}
      <mesh position={[0, 0.72, 2.02]} castShadow>
        <boxGeometry args={[1.76, 0.64, 0.55]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.3} metalness={0.15} />
      </mesh>
      {/* Windshield */}
      <mesh position={[0, 1.24, 1.9]} rotation={[-0.28, 0, 0]}>
        <boxGeometry args={[1.64, 0.56, 0.06]} />
        <meshStandardMaterial color="#38BDF8" metalness={0.45} roughness={0.15} />
      </mesh>
      {/* Front Bumper + Headlights */}
      <mesh position={[0, 0.44, 2.3]}>
        <boxGeometry args={[1.82, 0.2, 0.12]} />
        <meshStandardMaterial color="#334155" roughness={0.5} />
      </mesh>
      {[-0.64, 0.64].map((hx, i) => (
        <mesh key={i} position={[hx, 0.7, 2.3]}>
          <boxGeometry args={[0.3, 0.16, 0.04]} />
          <meshStandardMaterial color="#FEF9C3" emissive="#FEF08A" emissiveIntensity={0.8} />
        </mesh>
      ))}
      {/* Roof Emergency Lightbar */}
      <mesh position={[0, 1.66, 1.32]}>
        <boxGeometry args={[1.3, 0.12, 0.24]} />
        <meshStandardMaterial color="#1E293B" roughness={0.4} />
      </mesh>
      <mesh position={[-0.36, 1.72, 1.32]}>
        <boxGeometry args={[0.48, 0.11, 0.2]} />
        <meshStandardMaterial ref={redLightRef} color="#E11D48" emissive="#E11D48" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0.36, 1.72, 1.32]}>
        <boxGeometry args={[0.48, 0.11, 0.2]} />
        <meshStandardMaterial ref={blueLightRef} color="#0284C7" emissive="#0284C7" emissiveIntensity={1.2} />
      </mesh>
      {/* 4 Wheels */}
      {[
        [-0.94, 0.34, 1.52],
        [0.94, 0.34, 1.52],
        [-0.94, 0.34, -1.05],
        [0.94, 0.34, -1.05],
      ].map(([wx, wy, wz], i) => (
        <group key={i} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.34, 0.34, 0.24, 14]} />
            <meshStandardMaterial color="#1E293B" roughness={0.8} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.18, 0.18, 0.26, 10]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Clean low-poly modern car */
function CityCar({
  color,
  position,
  rotationY = 0,
}: {
  color: string;
  position?: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[1.55, 0.5, 3.3]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.88, -0.12]} castShadow>
        <boxGeometry args={[1.34, 0.46, 1.65]} />
        <meshStandardMaterial color="#E0F2FE" roughness={0.2} metalness={0.3} />
      </mesh>
      {[
        [-0.76, 0.24, 1.0],
        [0.76, 0.24, 1.0],
        [-0.76, 0.24, -1.0],
        [0.76, 0.24, -1.0],
      ].map(([wx, wy, wz], i) => (
        <mesh key={i} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.24, 0.24, 0.18, 10]} />
          <meshStandardMaterial color="#1E293B" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** Gently moving city traffic along the main hospital boulevard */
function MovingBoulevardTraffic() {
  const car1Ref = useRef<THREE.Group>(null);
  const car2Ref = useRef<THREE.Group>(null);
  const car3Ref = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (car1Ref.current) {
      car1Ref.current.position.x += dt * 4.4;
      if (car1Ref.current.position.x > 46) car1Ref.current.position.x = -46;
    }
    if (car2Ref.current) {
      car2Ref.current.position.x -= dt * 3.8;
      if (car2Ref.current.position.x < -46) car2Ref.current.position.x = 46;
    }
    if (car3Ref.current) {
      car3Ref.current.position.z += dt * 3.5;
      if (car3Ref.current.position.z > 42) car3Ref.current.position.z = -36;
    }
  });

  return (
    <group>
      <group ref={car1Ref} position={[-18, -0.24, 16.5]} rotation={[0, Math.PI / 2, 0]}>
        <CityCar color="#38BDF8" />
      </group>
      <group ref={car2Ref} position={[22, -0.24, 13.5]} rotation={[0, -Math.PI / 2, 0]}>
        <CityCar color="#F8FAFC" />
      </group>
      <group ref={car3Ref} position={[-19.2, -0.24, -10]} rotation={[0, 0, 0]}>
        <CityCar color="#94A3B8" />
      </group>
    </group>
  );
}

interface BuildingSpec {
  pos: [number, number, number];
  size: [number, number, number];
  variant: "clinic" | "glass" | "warm" | "slate";
  rooftopHvac?: boolean;
  medicalSign?: boolean;
}

const CITY_BUILDINGS: BuildingSpec[] = [
  // Midground Medical Research & Outpatient Campus (behind hospital, z = -19 to -24)
  { pos: [-11.5, 0, -20.5], size: [9.5, 11.5, 7.5], variant: "clinic", rooftopHvac: true, medicalSign: true },
  { pos: [1.5, 0, -22.5], size: [11, 15.5, 8.5], variant: "glass", rooftopHvac: true },
  { pos: [14.5, 0, -19.5], size: [9.5, 12.5, 7.5], variant: "warm", rooftopHvac: true },
  { pos: [-25.5, 0, -21.5], size: [9.0, 14.5, 8.0], variant: "slate", rooftopHvac: true },
  { pos: [27.0, 0, -21.5], size: [9.5, 11.5, 8.0], variant: "clinic", rooftopHvac: true },

  // Deeper Urban Skyline Layer (z = -33 to -38 for rich horizon depth)
  { pos: [-20, 0, -34], size: [10, 21, 9], variant: "glass", rooftopHvac: true },
  { pos: [-6, 0, -36], size: [11, 24, 9], variant: "clinic", rooftopHvac: true },
  { pos: [9, 0, -35], size: [10.5, 19.5, 8.5], variant: "slate", rooftopHvac: true },
  { pos: [24, 0, -34], size: [9.5, 17, 8.5], variant: "warm" },

  // Right Wing: Medical Parking Structure & Pharmacy Annex (x = +19 to +33)
  { pos: [19.8, 0, -5.5], size: [8.5, 7.2, 10.5], variant: "slate", rooftopHvac: true },
  { pos: [31.5, 0, -10.5], size: [8.5, 16, 8.5], variant: "glass", rooftopHvac: true },
  { pos: [31.5, 0, 1.5], size: [8.0, 10.0, 8.0], variant: "clinic" },

  // Across Left Side Street (x = -27 to -38)
  { pos: [-27.5, 0, -7.5], size: [8.5, 11.5, 9.5], variant: "warm", rooftopHvac: true },
  { pos: [-27.5, 0, 4.8], size: [8.0, 8.5, 8.5], variant: "clinic" },
  { pos: [-39.0, 0, -14.0], size: [9.5, 18.0, 9.0], variant: "glass" },
  { pos: [-38.5, 0, 1.0], size: [9.0, 13.5, 8.5], variant: "slate" },

  // Far South Skyline across Boulevard (z = +44 so Station 0/5 cameras never clip on any aspect ratio)
  { pos: [-16, 0, 44], size: [10, 11, 8], variant: "warm" },
  { pos: [0, 0, 45], size: [11, 13, 8], variant: "clinic" },
  { pos: [16, 0, 44], size: [10, 10, 8], variant: "slate" },
];

const CAMPUS_TREES: { pos: [number, number, number]; scale: number; tint: string }[] = [
  // Hospital courtyard planters & perimeter lawn
  { pos: [-9.2, -0.26, 5.8], scale: 1.05, tint: "#4D9A6A" },
  { pos: [-10.5, -0.26, 1.5], scale: 0.95, tint: "#3E885B" },
  { pos: [-9.8, -0.26, -3.5], scale: 1.1, tint: "#57A675" },
  { pos: [-8.5, -0.26, -8.2], scale: 1.0, tint: "#4D9A6A" },
  { pos: [9.4, -0.26, 6.2], scale: 1.05, tint: "#57A675" },
  { pos: [10.4, -0.26, 1.8], scale: 0.9, tint: "#4D9A6A" },
  { pos: [10.2, -0.26, -3.8], scale: 1.15, tint: "#3E885B" },
  { pos: [8.8, -0.26, -8.4], scale: 1.0, tint: "#57A675" },
  // Along Main Boulevard sidewalk
  { pos: [-12.5, -0.26, 10.6], scale: 0.95, tint: "#4D9A6A" },
  { pos: [12.5, -0.26, 10.6], scale: 1.0, tint: "#57A675" },
  { pos: [-11.0, -0.26, 20.6], scale: 1.05, tint: "#3E885B" },
  { pos: [4.5, -0.26, 20.6], scale: 0.95, tint: "#4D9A6A" },
  { pos: [17.5, -0.26, 20.6], scale: 1.05, tint: "#57A675" },
  // Along Left Side Avenue
  { pos: [-22.6, -0.26, -1.5], scale: 1.0, tint: "#4D9A6A" },
  { pos: [-22.6, -0.26, 8.5], scale: 0.92, tint: "#57A675" },
];

function HospitalEnvironment() {
  const roadTex = useMemo(() => createRoadTexture(), []);
  const signTex = useMemo(() => createMonumentSignTexture(), []);
  const facadeTextures = useMemo(
    () => ({
      clinic: createBuildingFacadeTexture("#F1F5F9", "#7DD3FC", "#E0F2FE", 6, 8),
      glass: createBuildingFacadeTexture("#CBD5E1", "#38BDF8", "#BAE6FD", 8, 10),
      warm: createBuildingFacadeTexture("#E7E5E4", "#64748B", "#FEF3C7", 5, 7),
      slate: createBuildingFacadeTexture("#DCE4EE", "#475569", "#E2E8F0", 6, 6),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      roadTex?.dispose();
      signTex?.dispose();
      Object.values(facadeTextures).forEach((t) => t?.dispose());
    };
  }, [roadTex, signTex, facadeTextures]);

  return (
    <group>
      {/* Expansive Ground & Campus Park Lawn */}
      <mesh position={[0, -0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial color="#C8DFC9" roughness={0.95} />
      </mesh>

      {/* Main Hospital Concrete Campus Plaza / Sidewalk Block */}
      <mesh position={[0, -0.28, 0.6]} receiveShadow>
        <boxGeometry args={[25.5, 0.14, 19.6]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.82} />
      </mesh>
      {/* Clean Sidewalk Perimeter Curb */}
      <mesh position={[0, -0.24, 10.45]} receiveShadow>
        <boxGeometry args={[25.8, 0.18, 0.28]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.75} />
      </mesh>

      {/* Courtyard Green Lawn Strips flanking the Hospital */}
      <mesh position={[-9.8, -0.205, -0.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 13.5]} />
        <meshStandardMaterial color="#A7D4A9" roughness={0.9} />
      </mesh>
      <mesh position={[9.8, -0.205, -0.6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 13.5]} />
        <meshStandardMaterial color="#A7D4A9" roughness={0.9} />
      </mesh>

      {/* Ambulance & Patient Drop-Off Driveway Loop (Passes directly in front of Porte-Cochere) */}
      <mesh position={[0, -0.202, 8.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[21.5, 3.2]} />
        <meshStandardMaterial color="#526073" roughness={0.88} />
      </mesh>
      {/* Driveway Entry & Exit Connectors to Main Avenue */}
      <mesh position={[-9.0, -0.202, 10.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3.4, 2.4]} />
        <meshStandardMaterial color="#526073" roughness={0.88} />
      </mesh>
      <mesh position={[9.0, -0.202, 10.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3.4, 2.4]} />
        <meshStandardMaterial color="#526073" roughness={0.88} />
      </mesh>
      {/* Red Emergency Drop-Off Zone Paint Strip */}
      <mesh position={[2.6, -0.195, 6.72]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.4, 0.24]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>

      {/* Main 2-Lane City Boulevard (East-West along z = 15.0) */}
      <mesh position={[0, -0.25, 15.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 7.0]} />
        <meshStandardMaterial map={roadTex} color="#FFFFFF" roughness={0.85} />
      </mesh>
      {/* South Sidewalk across Boulevard */}
      <mesh position={[0, -0.28, 20.6]} receiveShadow>
        <boxGeometry args={[120, 0.14, 4.2]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.85} />
      </mesh>

      {/* Cross-Street / Side Avenue (North-South along x = -17.5) */}
      <mesh position={[-17.5, -0.245, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[110, 6.4]} />
        <meshStandardMaterial map={roadTex} color="#FFFFFF" roughness={0.85} />
      </mesh>
      {/* Clean Intersection Asphalt Square */}
      <mesh position={[-17.5, -0.24, 15.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.2, 7.2]} />
        <meshStandardMaterial color="#475569" roughness={0.85} />
      </mesh>

      {/* Pedestrian Zebra Crosswalk in front of Hospital Entrance */}
      {[-1.8, -1.1, -0.4, 0.3, 1.0, 1.7].map((zx, i) => (
        <mesh key={i} position={[zx, -0.238, 15.0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.38, 5.4]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}
      {/* Crosswalk on Left Intersection */}
      {[-19.2, -18.5, -17.8, -17.1, -16.4, -15.7].map((zx, i) => (
        <mesh key={`cw2-${i}`} position={[zx, -0.236, 10.6]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.36, 2.2]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}

      {/* Back Service Road behind Hospital (z = -12.5) */}
      <mesh position={[4, -0.25, -12.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[95, 5.0]} />
        <meshStandardMaterial color="#526073" roughness={0.88} />
      </mesh>

      {/* Hospital Roadside Monument Sign by Main Entrance */}
      <group position={[-5.4, -0.2, 10.2]} rotation={[0, 0.16, 0]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <boxGeometry args={[3.2, 0.44, 0.45]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.05, 0]} castShadow>
          <boxGeometry args={[2.9, 1.32, 0.24]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.05, 0.125]}>
          <planeGeometry args={[2.72, 1.18]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
        <mesh position={[0, 1.05, -0.125]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.72, 1.18]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      </group>

      {/* Parked 3D Hospital Ambulance at Emergency Canopy */}
      <HospitalAmbulance position={[3.0, -0.18, 8.2]} rotationY={-Math.PI / 2} />

      {/* Visitor Parking Bay on Right-Front Side with 2 Parked Cars */}
      <group position={[14.2, -0.2, 7.6]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[6.2, 5.2]} />
          <meshStandardMaterial color="#64748B" roughness={0.85} />
        </mesh>
        {[-2.2, 0, 2.2].map((px, i) => (
          <mesh key={i} position={[px, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.1, 4.4]} />
            <meshBasicMaterial color="#E2E8F0" />
          </mesh>
        ))}
        <CityCar color="#0EA5E9" position={[-1.1, 0, 0.1]} rotationY={0} />
        <CityCar color="#CBD5E1" position={[1.1, 0, 0.1]} rotationY={Math.PI} />
      </group>

      {/* Animated Boulevard Traffic */}
      <MovingBoulevardTraffic />

      {/* Modern Streetlamps */}
      <StreetLamp position={[-10.2, -0.22, 11.1]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[10.8, -0.22, 11.1]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[-2.5, -0.22, 19.2]} rotationY={Math.PI / 2} />
      <StreetLamp position={[14.5, -0.22, 19.2]} rotationY={Math.PI / 2} />
      <StreetLamp position={[-13.8, -0.22, -4.5]} rotationY={Math.PI} />

      {/* Surrounding City & Medical Campus Background Buildings */}
      {CITY_BUILDINGS.map((b, idx) => {
        const [w, h, d] = b.size;
        const tex = facadeTextures[b.variant];
        return (
          <group key={idx} position={[b.pos[0], -0.28, b.pos[2]]}>
            {/* Main Building Volume */}
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial
                map={tex}
                color="#FFFFFF"
                roughness={b.variant === "glass" ? 0.28 : 0.62}
                metalness={b.variant === "glass" ? 0.25 : 0.08}
              />
            </mesh>
            {/* Architectural Roof Parapet & Cap */}
            <mesh position={[0, h + 0.18, 0]} receiveShadow>
              <boxGeometry args={[w + 0.24, 0.36, d + 0.24]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.55} />
            </mesh>
            {/* Ground-Floor Lobby Base Trim */}
            <mesh position={[0, 0.9, 0]}>
              <boxGeometry args={[w + 0.12, 1.8, d + 0.12]} />
              <meshStandardMaterial color="#94A3B8" roughness={0.5} />
            </mesh>
            {/* Optional Rooftop HVAC / Mechanical Penthouse */}
            {b.rooftopHvac && (
              <mesh position={[w * 0.16, h + 0.75, -d * 0.12]} castShadow>
                <boxGeometry args={[w * 0.36, 0.85, d * 0.32]} />
                <meshStandardMaterial color="#CBD5E1" roughness={0.6} />
              </mesh>
            )}
            {/* Optional Adjacent Clinic Medical Cross Emblem */}
            {b.medicalSign && (
              <group position={[0, h - 1.3, d / 2 + 0.08]}>
                <mesh>
                  <boxGeometry args={[1.6, 0.42, 0.08]} />
                  <meshStandardMaterial color="#0284C7" roughness={0.35} />
                </mesh>
                <mesh>
                  <boxGeometry args={[0.42, 1.6, 0.08]} />
                  <meshStandardMaterial color="#0284C7" roughness={0.35} />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {/* Campus Park Trees & Landscaping */}
      {CAMPUS_TREES.map((t, i) => (
        <CampusTree key={i} position={t.pos} scale={t.scale} tint={t.tint} />
      ))}
    </group>
  );
}

export default memo(HospitalEnvironment);
