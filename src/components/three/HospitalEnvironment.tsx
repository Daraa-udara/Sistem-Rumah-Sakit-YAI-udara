"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {
  createAsphaltTexture,
  createBarkTexture,
  createConcretePaverTexture,
  createContactShadowTexture,
  createFoliageTexture,
  createGrassTexture,
} from "./proceduralTextures";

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
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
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

  ctx.fillStyle = "#475569";
  ctx.fillRect(0, 0, w, h);

  // Subtle tire-wear lane strips
  ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
  ctx.fillRect(0, 44, w, 54);
  ctx.fillRect(0, h - 98, w, 54);

  // Fine mineral asphalt grit
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(226, 232, 240, 0.08)" : "rgba(15, 23, 42, 0.14)";
    ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
  }

  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(0, 12, w, 6);
  ctx.fillRect(0, h - 18, w, 6);

  ctx.fillStyle = "#FDE68A";
  for (let x = 20; x < w; x += 84) {
    ctx.fillRect(x, h / 2 - 4, 44, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 4;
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

  ctx.fillStyle = "#0284C7";
  ctx.fillRect(0, 0, 512, 76);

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

const CAMPUS_TREES: { pos: [number, number, number]; scale: number; tint: string }[] = [
  { pos: [-9.2, -0.26, 5.8], scale: 1.05, tint: "#6A9978" },
  { pos: [-10.5, -0.26, 1.5], scale: 0.95, tint: "#5C8A6B" },
  { pos: [-9.8, -0.26, -3.5], scale: 1.1, tint: "#74A282" },
  { pos: [-8.5, -0.26, -8.2], scale: 1.0, tint: "#6A9978" },
  { pos: [9.4, -0.26, 6.2], scale: 1.05, tint: "#74A282" },
  { pos: [10.4, -0.26, 1.8], scale: 0.9, tint: "#6A9978" },
  { pos: [10.2, -0.26, -3.8], scale: 1.15, tint: "#5C8A6B" },
  { pos: [8.8, -0.26, -8.4], scale: 1.0, tint: "#74A282" },
  { pos: [-12.5, -0.26, 10.6], scale: 0.95, tint: "#6A9978" },
  { pos: [12.5, -0.26, 10.6], scale: 1.0, tint: "#74A282" },
  { pos: [-11.0, -0.26, 20.6], scale: 1.05, tint: "#5C8A6B" },
  { pos: [4.5, -0.26, 20.6], scale: 0.95, tint: "#6A9978" },
  { pos: [17.5, -0.26, 20.6], scale: 1.05, tint: "#74A282" },
  { pos: [-22.6, -0.26, -1.5], scale: 1.0, tint: "#6A9978" },
  { pos: [-22.6, -0.26, 8.5], scale: 0.92, tint: "#74A282" },
];

/** Multi-Clustered Soft Architectural Trees + Ground Shadows (15 trees in ONLY 5 draw calls!) */
function InstancedCampusTrees({
  foliageTex,
  barkTex,
  contactShadowTex,
}: {
  foliageTex?: THREE.CanvasTexture;
  barkTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownMainRef = useRef<THREE.InstancedMesh>(null);
  const crownLeftRef = useRef<THREE.InstancedMesh>(null);
  const crownRightRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    CAMPUS_TREES.forEach((t, i) => {
      if (shadowRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 0.05, t.pos[2]);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(t.scale * 2.1, t.scale * 2.1, 1);
        dummy.updateMatrix();
        shadowRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (trunkRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 0.72 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (crownMainRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 2.05 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale * 0.95, t.scale * 0.85, t.scale * 0.95);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        crownMainRef.current.setMatrixAt(i, dummy.matrix);
        crownMainRef.current.setColorAt(i, color.set(t.tint));
      }
      if (crownLeftRef.current) {
        dummy.position.set(t.pos[0] - 0.42 * t.scale, t.pos[1] + 1.72 * t.scale, t.pos[2] + 0.25 * t.scale);
        dummy.scale.set(t.scale * 0.68, t.scale * 0.62, t.scale * 0.68);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.updateMatrix();
        crownLeftRef.current.setMatrixAt(i, dummy.matrix);
        crownLeftRef.current.setColorAt(i, color.set(t.tint).offsetHSL(0.01, -0.02, 0.04));
      }
      if (crownRightRef.current) {
        dummy.position.set(t.pos[0] + 0.4 * t.scale, t.pos[1] + 1.76 * t.scale, t.pos[2] - 0.24 * t.scale);
        dummy.scale.set(t.scale * 0.65, t.scale * 0.58, t.scale * 0.65);
        dummy.rotation.set(0, i * 1.4, 0);
        dummy.updateMatrix();
        crownRightRef.current.setMatrixAt(i, dummy.matrix);
        crownRightRef.current.setColorAt(i, color.set(t.tint).offsetHSL(-0.01, 0, -0.04));
      }
    });
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true;
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    [crownMainRef, crownLeftRef, crownRightRef].forEach((ref) => {
      if (ref.current) {
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      }
    });
  }, []);

  return (
    <group>
      <instancedMesh ref={shadowRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.55} />
      </instancedMesh>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <cylinderGeometry args={[0.1, 0.16, 1.45, 8]} />
        <meshStandardMaterial map={barkTex} color="#FFFFFF" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={crownMainRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <sphereGeometry args={[0.88, 12, 10]} />
        <meshStandardMaterial map={foliageTex} color="#FFFFFF" roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={crownLeftRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <sphereGeometry args={[0.85, 10, 8]} />
        <meshStandardMaterial map={foliageTex} color="#FFFFFF" roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={crownRightRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <sphereGeometry args={[0.85, 10, 8]} />
        <meshStandardMaterial map={foliageTex} color="#FFFFFF" roughness={0.84} />
      </instancedMesh>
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
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.055, 0.085, 4.4, 6]} />
        <meshStandardMaterial color="#64748B" metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[0.45, 4.35, 0]} rotation={[0, 0, -0.1]}>
        <boxGeometry args={[0.95, 0.06, 0.08]} />
        <meshStandardMaterial color="#64748B" metalness={0.5} roughness={0.38} />
      </mesh>
      <mesh position={[0.88, 4.28, 0]}>
        <boxGeometry args={[0.36, 0.08, 0.2]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Refined Procedural 3D Hospital Ambulance with Beveled Roof, Wheel Arches, Tinted Glass & Contact Shadow */
function HospitalAmbulance({
  position,
  rotationY = Math.PI / 2,
  contactShadowTex,
}: {
  position: [number, number, number];
  rotationY?: number;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const redLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const blueLightRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    const flash = Math.sin(state.clock.elapsedTime * 7.0) > 0;
    if (redLightRef.current) redLightRef.current.emissiveIntensity = flash ? 1.5 : 0.2;
    if (blueLightRef.current) blueLightRef.current.emissiveIntensity = flash ? 0.2 : 1.5;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Grounded Contact Shadow beneath Ambulance */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.2]}>
        <planeGeometry args={[2.9, 5.1]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.88} />
      </mesh>
      {/* Main Medical Box Chassis + Beveled Roof Cap */}
      <mesh position={[0, 1.18, -0.45]} castShadow receiveShadow>
        <boxGeometry args={[1.95, 1.52, 2.75]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.28} metalness={0.14} />
      </mesh>
      <mesh position={[0, 1.98, -0.45]}>
        <boxGeometry args={[1.78, 0.12, 2.58]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.35} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.92, -0.45]}>
        <boxGeometry args={[2.0, 0.24, 2.79]} />
        <meshStandardMaterial color="#E11D48" roughness={0.35} />
      </mesh>
      {[-1.01, 1.01].map((sx, idx) => (
        <group key={idx} position={[sx, 1.45, -0.5]}>
          <mesh>
            <boxGeometry args={[0.03, 0.42, 0.14]} />
            <meshStandardMaterial color="#E11D48" roughness={0.35} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.03, 0.14, 0.42]} />
            <meshStandardMaterial color="#E11D48" roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* Sculpted Front Cab + Hood + Tinted Physical Glass Windshield */}
      <mesh position={[0, 0.98, 1.38]} castShadow receiveShadow>
        <boxGeometry args={[1.82, 1.16, 1.1]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.26} metalness={0.16} />
      </mesh>
      <mesh position={[0, 0.72, 2.02]}>
        <boxGeometry args={[1.76, 0.64, 0.55]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.28} metalness={0.16} />
      </mesh>
      <mesh position={[0, 1.24, 1.92]} rotation={[-0.28, 0, 0]}>
        <boxGeometry args={[1.64, 0.56, 0.06]} />
        <meshPhysicalMaterial color="#1E3A5F" metalness={0.25} roughness={0.08} clearcoat={1} />
      </mesh>
      {/* Front Grille & Bumper */}
      <mesh position={[0, 0.62, 2.3]}>
        <boxGeometry args={[0.92, 0.22, 0.06]} />
        <meshStandardMaterial color="#1E293B" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.42, 2.3]}>
        <boxGeometry args={[1.84, 0.2, 0.14]} />
        <meshStandardMaterial color="#334155" roughness={0.5} />
      </mesh>
      {/* Roof Lightbar */}
      <mesh position={[0, 1.66, 1.32]}>
        <boxGeometry args={[1.3, 0.12, 0.24]} />
        <meshStandardMaterial color="#1E293B" roughness={0.4} />
      </mesh>
      <mesh position={[-0.36, 1.74, 1.32]}>
        <boxGeometry args={[0.48, 0.11, 0.2]} />
        <meshStandardMaterial ref={redLightRef} color="#E11D48" emissive="#E11D48" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0.36, 1.74, 1.32]}>
        <boxGeometry args={[0.48, 0.11, 0.2]} />
        <meshStandardMaterial ref={blueLightRef} color="#0284C7" emissive="#0284C7" emissiveIntensity={1.2} />
      </mesh>
      {/* Wheel-Well Arches */}
      {[
        [-0.96, 0.46, 1.52],
        [0.96, 0.46, 1.52],
        [-0.96, 0.46, -1.05],
        [0.96, 0.46, -1.05],
      ].map(([ax, ay, az], i) => (
        <mesh key={`arch-${i}`} position={[ax, ay, az]}>
          <boxGeometry args={[0.14, 0.44, 0.84]} />
          <meshStandardMaterial color="#1E293B" roughness={0.75} />
        </mesh>
      ))}
      {/* Headlights & Red Taillights on Ambulance */}
      {[-0.64, 0.64].map((hx, i) => (
        <group key={`ahl-${i}`}>
          <mesh position={[hx, 0.68, 2.31]}>
            <boxGeometry args={[0.26, 0.14, 0.04]} />
            <meshBasicMaterial color="#FEF9C3" />
          </mesh>
          <mesh position={[hx, 0.68, -1.84]}>
            <boxGeometry args={[0.26, 0.16, 0.04]} />
            <meshBasicMaterial color="#E11D48" />
          </mesh>
        </group>
      ))}
      {[
        [-0.98, 0.34, 1.52],
        [0.98, 0.34, 1.52],
        [-0.98, 0.34, -1.05],
        [0.98, 0.34, -1.05],
      ].map(([wx, wy, wz], i) => (
        <group key={i} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh>
            <cylinderGeometry args={[0.34, 0.34, 0.24, 12]} />
            <meshStandardMaterial color="#0F172A" roughness={0.85} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.17, 0.17, 0.26, 10]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Clean low-poly modern car with visible tires, silver hubcaps, headlights & taillights */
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
      <mesh position={[0, 0.48, 0]}>
        <boxGeometry args={[1.52, 0.48, 3.3]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.9, -0.12]}>
        <boxGeometry args={[1.32, 0.44, 1.65]} />
        <meshStandardMaterial color="#BAE6FD" roughness={0.2} metalness={0.3} />
      </mesh>
      {[-0.5, 0.5].map((hx, i) => (
        <group key={`chl-${i}`}>
          <mesh position={[hx, 0.48, 1.66]}>
            <boxGeometry args={[0.24, 0.12, 0.04]} />
            <meshBasicMaterial color="#FEF9C3" />
          </mesh>
          <mesh position={[hx, 0.48, -1.66]}>
            <boxGeometry args={[0.24, 0.12, 0.04]} />
            <meshBasicMaterial color="#E11D48" />
          </mesh>
        </group>
      ))}
      {[
        [-0.8, 0.26, 1.0],
        [0.8, 0.26, 1.0],
        [-0.8, 0.26, -1.0],
        [0.8, 0.26, -1.0],
      ].map(([wx, wy, wz], i) => (
        <group key={i} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <mesh>
            <cylinderGeometry args={[0.26, 0.26, 0.2, 10]} />
            <meshStandardMaterial color="#0F172A" roughness={0.85} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.13, 0.13, 0.22, 8]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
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
      <group ref={car1Ref} position={[-18, -0.22, 16.5]} rotation={[0, Math.PI / 2, 0]}>
        <CityCar color="#38BDF8" />
      </group>
      <group ref={car2Ref} position={[22, -0.22, 13.5]} rotation={[0, -Math.PI / 2, 0]}>
        <CityCar color="#F8FAFC" />
      </group>
      <group ref={car3Ref} position={[-19.2, -0.22, -10]} rotation={[0, 0, 0]}>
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
  { pos: [27.0, 0, -21.5], size: [9.5, 11.5, 8.0], variant: "clinic" },

  // Deeper Urban Skyline Layer (z = -33 to -38)
  { pos: [-20, 0, -34], size: [10, 21, 9], variant: "glass" },
  { pos: [-6, 0, -36], size: [11, 24, 9], variant: "clinic" },
  { pos: [9, 0, -35], size: [10.5, 19.5, 8.5], variant: "slate" },
  { pos: [24, 0, -34], size: [9.5, 17, 8.5], variant: "warm" },

  // Right Wing: Medical Parking Structure & Pharmacy Annex
  { pos: [19.8, 0, -5.5], size: [8.5, 7.2, 10.5], variant: "slate", rooftopHvac: true },
  { pos: [31.5, 0, -10.5], size: [8.5, 16, 8.5], variant: "glass" },
  { pos: [31.5, 0, 1.5], size: [8.0, 10.0, 8.0], variant: "clinic" },

  // Across Left Side Street
  { pos: [-27.5, 0, -7.5], size: [8.5, 11.5, 9.5], variant: "warm", rooftopHvac: true },
  { pos: [-27.5, 0, 4.8], size: [8.0, 8.5, 8.5], variant: "clinic" },
  { pos: [-39.0, 0, -14.0], size: [9.5, 18.0, 9.0], variant: "glass" },
  { pos: [-38.5, 0, 1.0], size: [9.0, 13.5, 8.5], variant: "slate" },

  // Far South Skyline across Boulevard
  { pos: [-16, 0, 44], size: [10, 11, 8], variant: "warm" },
  { pos: [0, 0, 45], size: [11, 13, 8], variant: "clinic" },
  { pos: [16, 0, 44], size: [10, 10, 8], variant: "slate" },
];

function HospitalEnvironment() {
  const roadTex = useMemo(() => createRoadTexture(), []);
  const signTex = useMemo(() => createMonumentSignTexture(), []);
  const envTex = useMemo(
    () => ({
      grass: createGrassTexture(26, 26),
      courtyardGrass: createGrassTexture(2, 6),
      paverPlaza: createConcretePaverTexture(9, 7),
      paverWalk: createConcretePaverTexture(36, 1.5),
      asphaltDrive: createAsphaltTexture(7, 1.4),
      asphaltRoad: createAsphaltTexture(16, 1.4),
      asphaltLot: createAsphaltTexture(2.6, 2.2),
      foliage: createFoliageTexture(),
      bark: createBarkTexture(),
      contactShadow: createContactShadowTexture(),
    }),
    [],
  );
  // Muted contextual urban backdrop so the warmly lit Waiting Room cutaway stands out
  const facadeTextures = useMemo(
    () => ({
      clinic: createBuildingFacadeTexture("#E7EDF4", "#8DB4CC", "#DCEAF5", 6, 8),
      glass: createBuildingFacadeTexture("#D0DAE5", "#6EA3C2", "#C7DFEE", 8, 10),
      warm: createBuildingFacadeTexture("#E2E0DC", "#7B8794", "#F2EAD9", 5, 7),
      slate: createBuildingFacadeTexture("#D8E0E9", "#64748B", "#DCE4EC", 6, 6),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      roadTex?.dispose();
      signTex?.dispose();
      Object.values(envTex).forEach((t) => t?.dispose());
      Object.values(facadeTextures).forEach((t) => t?.dispose());
    };
  }, [roadTex, signTex, envTex, facadeTextures]);

  return (
    <group>
      {/* Expansive Ground & Campus Park Lawn */}
      <mesh position={[0, -0.36, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial map={envTex.grass} color="#FFFFFF" roughness={0.95} />
      </mesh>

      {/* Main Hospital Concrete Campus Plaza / Sidewalk Block */}
      <mesh position={[0, -0.29, 0.6]} receiveShadow>
        <boxGeometry args={[25.5, 0.14, 19.6]} />
        <meshStandardMaterial map={envTex.paverPlaza} color="#FFFFFF" roughness={0.82} />
      </mesh>
      <mesh position={[0, -0.25, 10.45]}>
        <boxGeometry args={[25.8, 0.18, 0.28]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.75} />
      </mesh>

      {/* Courtyard Green Lawn Strips flanking the Hospital */}
      <mesh position={[-9.8, -0.205, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 13.5]} />
        <meshStandardMaterial map={envTex.courtyardGrass} color="#DCEFD9" roughness={0.92} />
      </mesh>
      <mesh position={[9.8, -0.205, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 13.5]} />
        <meshStandardMaterial map={envTex.courtyardGrass} color="#DCEFD9" roughness={0.92} />
      </mesh>

      {/* Ambulance & Patient Drop-Off Driveway Loop */}
      <mesh position={[0, -0.202, 8.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[21.5, 3.2]} />
        <meshStandardMaterial map={envTex.asphaltDrive} color="#FFFFFF" roughness={0.88} />
      </mesh>
      <mesh position={[-9.0, -0.202, 10.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 2.4]} />
        <meshStandardMaterial map={envTex.asphaltLot} color="#FFFFFF" roughness={0.88} />
      </mesh>
      <mesh position={[9.0, -0.202, 10.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 2.4]} />
        <meshStandardMaterial map={envTex.asphaltLot} color="#FFFFFF" roughness={0.88} />
      </mesh>
      <mesh position={[2.6, -0.185, 6.72]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.4, 0.24]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>

      {/* Main 2-Lane City Boulevard */}
      <mesh position={[0, -0.26, 15.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 7.0]} />
        <meshStandardMaterial map={roadTex} color="#FFFFFF" roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.29, 20.6]}>
        <boxGeometry args={[120, 0.14, 4.2]} />
        <meshStandardMaterial map={envTex.paverWalk} color="#FFFFFF" roughness={0.85} />
      </mesh>

      {/* Cross-Street / Side Avenue */}
      <mesh position={[-17.5, -0.245, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
        <planeGeometry args={[110, 6.4]} />
        <meshStandardMaterial map={roadTex} color="#FFFFFF" roughness={0.85} />
      </mesh>
      <mesh position={[-17.5, -0.228, 15.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.2, 7.2]} />
        <meshStandardMaterial map={envTex.asphaltLot} color="#E2E8F0" roughness={0.86} />
      </mesh>

      {/* Pedestrian Zebra Crosswalks (Clean 0.03m vertical separation) */}
      {[-1.8, -1.1, -0.4, 0.3, 1.0, 1.7].map((zx, i) => (
        <mesh key={i} position={[zx, -0.225, 15.0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.38, 5.4]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}
      {[-19.2, -18.5, -17.8, -17.1, -16.4, -15.7].map((zx, i) => (
        <mesh key={`cw2-${i}`} position={[zx, -0.215, 10.6]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.36, 2.2]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}

      {/* Back Service Road behind Hospital */}
      <mesh position={[4, -0.26, -12.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[95, 5.0]} />
        <meshStandardMaterial map={envTex.asphaltRoad} color="#FFFFFF" roughness={0.88} />
      </mesh>

      {/* Hospital Roadside Monument Sign — Planes 0.035m proud of housing (Zero Z-Fighting!) */}
      <group position={[-5.4, -0.2, 10.2]} rotation={[0, 0.16, 0]}>
        <mesh position={[0, 0.22, 0]}>
          <boxGeometry args={[3.2, 0.44, 0.45]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.05, 0]}>
          <boxGeometry args={[2.9, 1.32, 0.24]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.05, 0.155]}>
          <planeGeometry args={[2.72, 1.18]} />
          <meshBasicMaterial map={signTex} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh position={[0, 1.05, -0.155]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.72, 1.18]} />
          <meshBasicMaterial map={signTex} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      </group>

      {/* Parked 3D Hospital Ambulance at Emergency Canopy */}
      <HospitalAmbulance
        position={[3.0, -0.18, 8.2]}
        rotationY={-Math.PI / 2}
        contactShadowTex={envTex.contactShadow}
      />

      {/* Visitor Parking Bay on Right-Front Side */}
      <group position={[14.2, -0.2, 7.6]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[6.2, 5.2]} />
          <meshStandardMaterial map={envTex.asphaltLot} color="#E2E8F0" roughness={0.86} />
        </mesh>
        {[-2.2, 0, 2.2].map((px, i) => (
          <mesh key={i} position={[px, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.1, 4.4]} />
            <meshBasicMaterial color="#E2E8F0" />
          </mesh>
        ))}
        <CityCar color="#0EA5E9" position={[-1.1, 0, 0.1]} rotationY={0} />
        <CityCar color="#CBD5E1" position={[1.1, 0, 0.1]} rotationY={Math.PI} />
      </group>

      {/* Animated Boulevard Traffic */}
      <MovingBoulevardTraffic />

      {/* Modern Streetlamps (Positioned cleanly outside Station 0–5 camera sightlines) */}
      <StreetLamp position={[-7.8, -0.22, 11.2]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[13.8, -0.22, 11.2]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[-5.5, -0.22, 19.6]} rotationY={Math.PI / 2} />
      <StreetLamp position={[16.5, -0.22, 19.6]} rotationY={Math.PI / 2} />
      <StreetLamp position={[-13.8, -0.22, -7.2]} rotationY={Math.PI} />

      {/* Surrounding City & Medical Campus Background Buildings (No expensive shadow casting) */}
      {CITY_BUILDINGS.map((b, idx) => {
        const [w, h, d] = b.size;
        const tex = facadeTextures[b.variant];
        return (
          <group key={idx} position={[b.pos[0], -0.28, b.pos[2]]}>
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial
                map={tex}
                color="#FFFFFF"
                roughness={b.variant === "glass" ? 0.28 : 0.62}
                metalness={b.variant === "glass" ? 0.22 : 0.06}
              />
            </mesh>
            <mesh position={[0, h + 0.18, 0]}>
              <boxGeometry args={[w + 0.24, 0.36, d + 0.24]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.55} />
            </mesh>
            {b.rooftopHvac && (
              <mesh position={[w * 0.16, h + 0.75, -d * 0.12]}>
                <boxGeometry args={[w * 0.36, 0.85, d * 0.32]} />
                <meshStandardMaterial color="#CBD5E1" roughness={0.6} />
              </mesh>
            )}
            {b.medicalSign && (
              <group position={[0, h - 1.3, d / 2 + 0.1]}>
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

      {/* Instanced Campus Park Trees (5 draw calls total for 15 multi-clustered trees!) */}
      <InstancedCampusTrees
        foliageTex={envTex.foliage}
        barkTex={envTex.bark}
        contactShadowTex={envTex.contactShadow}
      />
    </group>
  );
}

export default memo(HospitalEnvironment);
