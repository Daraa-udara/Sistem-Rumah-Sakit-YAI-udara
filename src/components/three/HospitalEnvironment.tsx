"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import {
  createAsphaltTexture,
  createBarkTexture,
  createBrickFacadeTexture,
  createConcretePaverTexture,
  createContactShadowTexture,
  createFoliageTexture,
  createFountainWaterTexture,
  createGrassTexture,
  createLimestoneApartmentTexture,
  createOfficeGlassFacadeTexture,
  createPrecastConcreteFacadeTexture,
} from "./proceduralTextures";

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

  ctx.fillStyle = "#3E4A5C";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
  ctx.fillRect(0, 44, w, 54);
  ctx.fillRect(0, h - 98, w, 54);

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

/** Procedural roadside Hospital Monument Sign ("WATCHGUARD HOSPITAL · 24/7 ER") */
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
  ctx.fillText("WATCHGUARD HOSPITAL", 32, 48);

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
  // Left & Right Hospital Courtyard Perimeter
  { pos: [-9.2, -0.26, 5.4], scale: 1.05, tint: "#5E966C" },
  { pos: [-10.6, -0.26, 0.2], scale: 1.0, tint: "#4F855E" },
  { pos: [-9.8, -0.26, -4.6], scale: 1.12, tint: "#6AA476" },
  { pos: [-8.6, -0.26, -8.8], scale: 1.04, tint: "#5E966C" },
  { pos: [9.4, -0.26, -4.4], scale: 1.15, tint: "#4F855E" },
  { pos: [8.8, -0.26, -8.8], scale: 1.02, tint: "#6AA476" },
  { pos: [11.6, -0.26, 0.5], scale: 0.96, tint: "#5E966C" },
  // Around Central Courtyard Fountain Lawn
  { pos: [-6.8, -0.26, 11.4], scale: 0.95, tint: "#6AA476" },
  { pos: [6.8, -0.26, 11.4], scale: 0.98, tint: "#538B62" },
  { pos: [-11.8, -0.26, 12.6], scale: 1.08, tint: "#5E966C" },
  { pos: [16.8, -0.26, 12.2], scale: 1.05, tint: "#6AA476" },
  // Main Boulevard Shade Trees (North & South Sidewalks)
  { pos: [-15.0, -0.26, 22.8], scale: 1.1, tint: "#4F855E" },
  { pos: [-7.0, -0.26, 22.8], scale: 1.0, tint: "#6AA476" },
  { pos: [2.5, -0.26, 22.8], scale: 1.05, tint: "#5E966C" },
  { pos: [11.5, -0.26, 22.8], scale: 1.08, tint: "#4F855E" },
  { pos: [20.5, -0.26, 22.8], scale: 1.02, tint: "#6AA476" },
  { pos: [-24.5, -0.26, 22.8], scale: 1.05, tint: "#5E966C" },
  // Left Avenue & Outer Campus Canopy
  { pos: [-23.4, -0.26, -1.5], scale: 1.08, tint: "#5E966C" },
  { pos: [-23.4, -0.26, 7.5], scale: 0.98, tint: "#6AA476" },
  { pos: [-23.4, -0.26, 14.5], scale: 1.04, tint: "#4F855E" },
  { pos: [-23.4, -0.26, -10.5], scale: 1.1, tint: "#538B62" },
  // Rear Park Buffer & Right Avenue
  { pos: [-14.0, -0.26, -15.6], scale: 1.12, tint: "#5E966C" },
  { pos: [-4.0, -0.26, -15.6], scale: 1.06, tint: "#6AA476" },
  { pos: [6.0, -0.26, -15.6], scale: 1.1, tint: "#4F855E" },
  { pos: [16.5, -0.26, -15.6], scale: 1.05, tint: "#5E966C" },
  { pos: [22.5, -0.26, 4.5], scale: 1.02, tint: "#6AA476" },
  { pos: [22.5, -0.26, 13.0], scale: 1.08, tint: "#4F855E" },
  { pos: [24.8, -0.26, -4.5], scale: 1.0, tint: "#5E966C" },
];

const CYPRESS_POSITIONS: [number, number, number][] = [
  [-5.6, -0.24, 9.6],
  [5.6, -0.24, 9.6],
  [-5.6, -0.24, 15.0],
  [5.6, -0.24, 15.0],
  [-8.2, -0.24, 7.2],
  [7.8, -0.24, 6.2],
];

const BOLLARD_POSITIONS: [number, number, number][] = [
  [-2.4, -0.2, 10.6],
  [2.4, -0.2, 10.6],
  [-2.4, -0.2, 14.0],
  [2.4, -0.2, 14.0],
  [-4.2, -0.2, 12.3],
  [4.2, -0.2, 12.3],
  [-3.8, -0.2, 6.8],
  [3.8, -0.2, 6.8],
];

const HEDGE_SPECS: { pos: [number, number, number]; scale: [number, number, number] }[] = [
  { pos: [-8.6, -0.05, 6.2], scale: [3.4, 0.55, 0.7] },
  { pos: [-11.5, -0.05, 9.6], scale: [0.7, 0.55, 4.2] },
  { pos: [16.4, -0.05, 6.2], scale: [0.7, 0.55, 4.8] },
  { pos: [-4.6, -0.05, 16.0], scale: [3.2, 0.45, 0.65] },
  { pos: [4.6, -0.05, 16.0], scale: [3.2, 0.45, 0.65] },
  { pos: [0, -0.05, -7.8], scale: [12.5, 0.6, 0.75] },
];

// Shared unit geometry for all distant background city buildings (zero duplicate BoxGeometry allocations)
const ENV_BOX_UNIT = new THREE.BoxGeometry(1, 1, 1);

/** Multi-Clustered Lush Bark & Foliage Trees + Ornamental Cypresses + Hedges + Bollards (InstancedMesh + gentle wind sway!) */
function InstancedCampusLandscape({
  foliageTex,
  barkTex,
  contactShadowTex,
}: {
  foliageTex?: THREE.CanvasTexture;
  barkTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const swayGroupRef = useRef<THREE.Group>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownMainRef = useRef<THREE.InstancedMesh>(null);
  const crownLeftRef = useRef<THREE.InstancedMesh>(null);
  const crownRightRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  const cypressRef = useRef<THREE.InstancedMesh>(null);
  const hedgeRef = useRef<THREE.InstancedMesh>(null);
  const bollardBodyRef = useRef<THREE.InstancedMesh>(null);
  const bollardCapRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    CAMPUS_TREES.forEach((t, i) => {
      if (shadowRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 0.05, t.pos[2]);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(t.scale * 2.25, t.scale * 2.25, 1);
        dummy.updateMatrix();
        shadowRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (trunkRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 0.8 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.rotation.set(0, i * 0.5, 0);
        dummy.updateMatrix();
        trunkRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (crownMainRef.current) {
        dummy.position.set(t.pos[0], t.pos[1] + 2.22 * t.scale, t.pos[2]);
        dummy.scale.set(t.scale * 1.02, t.scale * 0.9, t.scale * 1.02);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.updateMatrix();
        crownMainRef.current.setMatrixAt(i, dummy.matrix);
        crownMainRef.current.setColorAt(i, color.set(t.tint));
      }
      if (crownLeftRef.current) {
        dummy.position.set(t.pos[0] - 0.46 * t.scale, t.pos[1] + 1.85 * t.scale, t.pos[2] + 0.28 * t.scale);
        dummy.scale.set(t.scale * 0.72, t.scale * 0.65, t.scale * 0.72);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.updateMatrix();
        crownLeftRef.current.setMatrixAt(i, dummy.matrix);
        crownLeftRef.current.setColorAt(i, color.set(t.tint).offsetHSL(0.015, 0.02, 0.05));
      }
      if (crownRightRef.current) {
        dummy.position.set(t.pos[0] + 0.44 * t.scale, t.pos[1] + 1.9 * t.scale, t.pos[2] - 0.26 * t.scale);
        dummy.scale.set(t.scale * 0.68, t.scale * 0.6, t.scale * 0.68);
        dummy.rotation.set(0, i * 1.4, 0);
        dummy.updateMatrix();
        crownRightRef.current.setMatrixAt(i, dummy.matrix);
        crownRightRef.current.setColorAt(i, color.set(t.tint).offsetHSL(-0.015, 0, -0.05));
      }
    });

    CYPRESS_POSITIONS.forEach(([cx, cy, cz], i) => {
      if (!cypressRef.current) return;
      dummy.position.set(cx, cy + 1.35, cz);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cypressRef.current.setMatrixAt(i, dummy.matrix);
    });

    HEDGE_SPECS.forEach((h, i) => {
      if (!hedgeRef.current) return;
      dummy.position.set(...h.pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(...h.scale);
      dummy.updateMatrix();
      hedgeRef.current.setMatrixAt(i, dummy.matrix);
    });

    BOLLARD_POSITIONS.forEach(([bx, by, bz], i) => {
      if (bollardBodyRef.current) {
        dummy.position.set(bx, by + 0.34, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollardBodyRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (bollardCapRef.current) {
        dummy.position.set(bx, by + 0.64, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bollardCapRef.current.setMatrixAt(i, dummy.matrix);
      }
    });

    [shadowRef, trunkRef, crownMainRef, crownLeftRef, crownRightRef, cypressRef, hedgeRef, bollardBodyRef, bollardCapRef].forEach((r) => {
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      }
    });
  }, []);

  // Subtle architectural wind sway on tree foliage clusters (single group tilt — zero matrix loop overhead)
  useFrame((state) => {
    if (swayGroupRef.current) {
      swayGroupRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.9) * 0.008;
    }
  });

  return (
    <group>
      <instancedMesh ref={shadowRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.55} />
      </instancedMesh>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
        <cylinderGeometry args={[0.1, 0.17, 1.6, 8]} />
        <meshLambertMaterial map={barkTex} color="#FFFFFF" />
      </instancedMesh>
      <group ref={swayGroupRef}>
        <instancedMesh ref={crownMainRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
          <dodecahedronGeometry args={[0.92, 1]} />
          <meshLambertMaterial map={foliageTex} color="#FFFFFF" />
        </instancedMesh>
        <instancedMesh ref={crownLeftRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
          <dodecahedronGeometry args={[0.86, 1]} />
          <meshLambertMaterial map={foliageTex} color="#FFFFFF" />
        </instancedMesh>
        <instancedMesh ref={crownRightRef} args={[undefined, undefined, CAMPUS_TREES.length]}>
          <dodecahedronGeometry args={[0.84, 1]} />
          <meshLambertMaterial map={foliageTex} color="#FFFFFF" />
        </instancedMesh>
      </group>
      <instancedMesh ref={cypressRef} args={[undefined, undefined, CYPRESS_POSITIONS.length]}>
        <coneGeometry args={[0.42, 2.5, 9]} />
        <meshLambertMaterial map={foliageTex} color="#3D7854" />
      </instancedMesh>
      <instancedMesh ref={hedgeRef} args={[undefined, undefined, HEDGE_SPECS.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshLambertMaterial map={foliageTex} color="#4B8B61" />
      </instancedMesh>
      <instancedMesh ref={bollardBodyRef} args={[undefined, undefined, BOLLARD_POSITIONS.length]}>
        <cylinderGeometry args={[0.06, 0.07, 0.68, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={bollardCapRef} args={[undefined, undefined, BOLLARD_POSITIONS.length]}>
        <cylinderGeometry args={[0.064, 0.064, 0.11, 8]} />
        <meshBasicMaterial color="#FEF3C7" />
      </instancedMesh>
    </group>
  );
}

/** Central Circular Tiered Stone Water Fountain with Animated Shimmer & Parabolic Water Arc Jets */
function CourtyardWaterFountain({
  waterTex,
  paverTex,
}: {
  waterTex?: THREE.CanvasTexture;
  paverTex?: THREE.CanvasTexture;
}) {
  const waterDiscRef = useRef<THREE.Mesh>(null);
  const jetsGroupRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (waterDiscRef.current) {
      waterDiscRef.current.rotation.z += delta * 0.22;
    }
    if (jetsGroupRef.current) {
      const pulse = 0.9 + Math.sin(t * 5.2) * 0.12;
      jetsGroupRef.current.scale.set(1, pulse, 1);
    }
  });

  return (
    <group position={[0, -0.2, 12.3]}>
      {/* Circular Manicured Lawn Medallion Surrounding Fountain */}
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.9, 32]} />
        <meshLambertMaterial color="#B7D7B7" />
      </mesh>
      {/* Stone Ring Curb Around Lawn */}
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.9, 0.1, 8, 36]} />
        <meshStandardMaterial map={paverTex} color="#E2E8F0" roughness={0.6} />
      </mesh>
      {/* Four Radiating Concrete Paver Walkways */}
      {[0, Math.PI / 2].map((ang, i) => (
        <mesh key={`walk-${i}`} position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, ang]}>
          <planeGeometry args={[1.2, 8.2]} />
          <meshLambertMaterial map={paverTex} color="#F1F5F9" />
        </mesh>
      ))}

      {/* Outer Circular Stone Basin Wall */}
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.3, 2.42, 0.52, 28]} />
        <meshStandardMaterial map={paverTex} color="#F8FAFC" roughness={0.48} />
      </mesh>
      {/* Basin Rim Coping */}
      <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.26, 0.11, 8, 28]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
      </mesh>
      {/* Animated Shimmering Turquoise Water Surface */}
      <mesh ref={waterDiscRef} position={[0, 0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.16, 28]} />
        <meshStandardMaterial map={waterTex} roughness={0.14} metalness={0.22} color="#FFFFFF" />
      </mesh>
      {/* Tier 2 Stone Pedestal & Bowl */}
      <mesh position={[0, 0.72, 0]}>
        <cylinderGeometry args={[0.38, 0.5, 0.55, 16]} />
        <meshStandardMaterial color="#F1F5F9" roughness={0.42} />
      </mesh>
      <mesh position={[0, 1.02, 0]}>
        <cylinderGeometry args={[1.05, 0.6, 0.24, 20]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.38} />
      </mesh>
      <mesh position={[0, 1.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.96, 18]} />
        <meshStandardMaterial map={waterTex} roughness={0.12} metalness={0.22} color="#E0F2FE" />
      </mesh>
      {/* Top Finial Spout */}
      <mesh position={[0, 1.38, 0]}>
        <cylinderGeometry args={[0.16, 0.24, 0.46, 14]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
      </mesh>

      {/* Animated Central Plume & 4 Parabolic Water Arc Jets */}
      <group ref={jetsGroupRef} position={[0, 1.56, 0]}>
        <mesh position={[0, 0.34, 0]}>
          <cylinderGeometry args={[0.04, 0.14, 0.72, 10]} />
          <meshBasicMaterial color="#E0F2FE" transparent opacity={0.78} depthWrite={false} />
        </mesh>
        {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ang, i) => (
          <mesh
            key={`jet-${i}`}
            position={[Math.cos(ang) * 0.72, -0.45, Math.sin(ang) * 0.72]}
            rotation={[0, -ang, 0]}
          >
            <torusGeometry args={[0.68, 0.032, 6, 14, Math.PI]} />
            <meshBasicMaterial color="#BAE6FD" transparent opacity={0.72} depthWrite={false} />
          </mesh>
        ))}
      </group>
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

/** Detailed Procedural 3D Hospital Ambulance with Sculpted Cab, Livery, Wheels & Flashing Lightbars */
function HospitalAmbulance({
  position,
  rotationY = Math.PI / 2,
  contactShadowTex,
  phaseOffset = 0,
}: {
  position?: [number, number, number];
  rotationY?: number;
  contactShadowTex?: THREE.CanvasTexture;
  phaseOffset?: number;
}) {
  const redLightRef = useRef<THREE.MeshStandardMaterial>(null);
  const blueLightRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    const flash = Math.sin(state.clock.elapsedTime * 7.0 + phaseOffset) > 0;
    if (redLightRef.current) redLightRef.current.emissiveIntensity = flash ? 1.5 : 0.2;
    if (blueLightRef.current) blueLightRef.current.emissiveIntensity = flash ? 0.2 : 1.5;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.2]}>
        <planeGeometry args={[2.9, 5.1]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.84} />
      </mesh>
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
      <mesh position={[0, 0.72, -0.45]}>
        <boxGeometry args={[2.0, 0.09, 2.79]} />
        <meshStandardMaterial color="#0284C7" roughness={0.35} />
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
        <meshStandardMaterial color="#1E3A5F" metalness={0.35} roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.62, 2.3]}>
        <boxGeometry args={[0.92, 0.22, 0.06]} />
        <meshStandardMaterial color="#1E293B" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.42, 2.3]}>
        <boxGeometry args={[1.84, 0.2, 0.14]} />
        <meshStandardMaterial color="#334155" roughness={0.5} />
      </mesh>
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

/** 1 Active Ambulance Cruising Smoothly Around the Curved Driveway Loop */
function CruisingCampusAmbulance({ contactShadowTex }: { contactShadowTex?: THREE.CanvasTexture }) {
  const ref = useRef<THREE.Group>(null);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-8.8, -0.18, 15.8),
          new THREE.Vector3(-8.2, -0.18, 11.2),
          new THREE.Vector3(-5.0, -0.18, 8.2),
          new THREE.Vector3(0.0, -0.18, 7.9),
          new THREE.Vector3(5.2, -0.18, 8.3),
          new THREE.Vector3(8.2, -0.18, 11.6),
          new THREE.Vector3(8.6, -0.18, 15.8),
          new THREE.Vector3(0.0, -0.18, 17.6),
        ],
        true,
      ),
    [],
  );
  const posTmp = useMemo(() => new THREE.Vector3(), []);
  const tanTmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const grp = ref.current;
    if (!grp) return;
    const u = (state.clock.elapsedTime * 0.045) % 1;
    curve.getPointAt(u, posTmp);
    curve.getTangentAt(u, tanTmp);
    grp.position.copy(posTmp);
    grp.rotation.y = Math.atan2(tanTmp.x, tanTmp.z);
  });

  return (
    <group ref={ref}>
      <HospitalAmbulance rotationY={0} contactShadowTex={contactShadowTex} phaseOffset={2.2} />
    </group>
  );
}

/** Clean modern visitor vehicle */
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

/** Exterior Visitors Strolling Naturally Across the Front Entry Plaza */
function StrollingPlazaVisitors() {
  const v1Ref = useRef<THREE.Group>(null);
  const v2Ref = useRef<THREE.Group>(null);
  const v3Ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (v1Ref.current) {
      const s = Math.sin(t * 0.42);
      v1Ref.current.position.x = -2.8 + s * 2.2;
      v1Ref.current.position.y = -0.18 + Math.abs(Math.sin(t * 4.5)) * 0.04;
      v1Ref.current.rotation.y = Math.cos(t * 0.42) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    if (v2Ref.current) {
      const s = Math.sin(t * 0.34 + 1.6);
      v2Ref.current.position.z = 9.4 + s * 1.4;
      v2Ref.current.position.y = -0.18 + Math.abs(Math.sin(t * 4.1)) * 0.04;
      v2Ref.current.rotation.y = Math.cos(t * 0.34 + 1.6) > 0 ? 0 : Math.PI;
    }
    if (v3Ref.current) {
      const s = Math.sin(t * 0.38 + 3.1);
      v3Ref.current.position.x = 3.2 + s * 1.8;
      v3Ref.current.position.y = -0.18 + Math.abs(Math.sin(t * 4.4)) * 0.04;
      v3Ref.current.rotation.y = Math.cos(t * 0.38 + 3.1) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  });

  const renderVisitor = (shirt: string, pants: string) => (
    <group>
      <mesh position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.1, 0.11, 0.72, 8]} />
        <meshLambertMaterial color={pants} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.14, 0.12, 0.56, 8]} />
        <meshLambertMaterial color={shirt} />
      </mesh>
      <mesh position={[0, 1.44, 0]}>
        <sphereGeometry args={[0.11, 8, 8]} />
        <meshLambertMaterial color="#E6BE9A" />
      </mesh>
    </group>
  );

  return (
    <group>
      <group ref={v1Ref} position={[-2.8, -0.18, 6.55]}>
        {renderVisitor("#0284C7", "#334155")}
      </group>
      <group ref={v2Ref} position={[-4.8, -0.18, 9.4]}>
        {renderVisitor("#0D9488", "#1E293B")}
      </group>
      <group ref={v3Ref} position={[3.2, -0.18, 6.65]}>
        {renderVisitor("#6366F1", "#475569")}
      </group>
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
      <group ref={car1Ref} position={[-18, -0.22, 19.6]} rotation={[0, Math.PI / 2, 0]}>
        <CityCar color="#38BDF8" />
      </group>
      <group ref={car2Ref} position={[22, -0.22, 17.2]} rotation={[0, -Math.PI / 2, 0]}>
        <CityCar color="#F8FAFC" />
      </group>
      <group ref={car3Ref} position={[-20.2, -0.22, -10]} rotation={[0, 0, 0]}>
        <CityCar color="#94A3B8" />
      </group>
    </group>
  );
}

interface BuildingSpec {
  pos: [number, number, number];
  size: [number, number, number];
  variant: "brick" | "concrete" | "limestone" | "glass";
  rooftopHvac?: boolean;
  steppedCrown?: boolean;
  awningColor?: string;
}

// 24 Varied Textured Background Buildings (3 to 12 Stories) wrapping rear, left, and right city blocks
const CITY_BUILDINGS: BuildingSpec[] = [
  // Rear Midground Clinic Annexes & Apartments (z = -21 to -25)
  { pos: [-12.5, 0, -21.5], size: [9.5, 11.8, 7.6], variant: "brick", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [0.5, 0, -23.5], size: [11.2, 18.5, 8.6], variant: "glass", rooftopHvac: true, steppedCrown: true },
  { pos: [13.5, 0, -20.5], size: [9.4, 13.5, 7.5], variant: "limestone", rooftopHvac: true, awningColor: "#059669" },
  { pos: [-25.5, 0, -22.5], size: [9.2, 15.5, 8.2], variant: "concrete", rooftopHvac: true },
  { pos: [26.0, 0, -22.5], size: [9.5, 12.2, 8.0], variant: "brick", awningColor: "#0F766E" },

  // Deeper Urban Skyline Towers (8–12 Stories, z = -34 to -39)
  { pos: [-28, 0, -35], size: [10.0, 23.0, 9.0], variant: "concrete", steppedCrown: true },
  { pos: [-15, 0, -36], size: [10.8, 28.0, 9.2], variant: "glass", steppedCrown: true },
  { pos: [-2, 0, -37], size: [11.0, 32.0, 9.5], variant: "glass", steppedCrown: true },
  { pos: [12, 0, -36], size: [10.2, 24.5, 8.8], variant: "concrete", steppedCrown: true },
  { pos: [26, 0, -35], size: [9.8, 20.0, 8.5], variant: "limestone", rooftopHvac: true },

  // Right Wing City Block (Pharmacy, Diagnostics Tower & Residential)
  { pos: [22.8, 0, -6.5], size: [8.6, 9.5, 10.2], variant: "brick", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [33.5, 0, -11.5], size: [9.0, 21.0, 8.8], variant: "glass", steppedCrown: true },
  { pos: [33.5, 0, 1.5], size: [8.4, 13.0, 8.2], variant: "limestone", rooftopHvac: true },
  { pos: [33.5, 0, 13.5], size: [8.6, 10.5, 8.2], variant: "concrete", awningColor: "#0D9488" },
  { pos: [25.0, 0, 29.0], size: [9.4, 12.0, 8.2], variant: "brick" },

  // Left Wing City Block Across Side Avenue
  { pos: [-28.5, 0, -8.5], size: [8.6, 12.8, 9.4], variant: "limestone", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [-28.5, 0, 4.5], size: [8.2, 10.2, 8.4], variant: "brick", awningColor: "#E11D48" },
  { pos: [-28.5, 0, 15.0], size: [8.2, 9.2, 8.0], variant: "concrete" },
  { pos: [-40.0, 0, -14.5], size: [9.8, 24.0, 9.2], variant: "glass", steppedCrown: true },
  { pos: [-39.5, 0, 0.5], size: [9.2, 16.5, 8.6], variant: "concrete", rooftopHvac: true },
  { pos: [-39.5, 0, 13.5], size: [9.0, 13.5, 8.4], variant: "limestone" },

  // Far South Skyline Across Boulevard (framed gently behind distant edge)
  { pos: [-17, 0, 45], size: [10.2, 13.0, 8.2], variant: "limestone" },
  { pos: [0, 0, 46], size: [11.0, 15.0, 8.4], variant: "concrete" },
  { pos: [17, 0, 45], size: [10.0, 11.5, 8.2], variant: "brick" },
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
      water: createFountainWaterTexture(),
      contactShadow: createContactShadowTexture(),
    }),
    [],
  );
  const facadeTextures = useMemo(
    () => ({
      brick: createBrickFacadeTexture("#C78F74", "#E8DFD5"),
      concrete: createPrecastConcreteFacadeTexture(),
      limestone: createLimestoneApartmentTexture(),
      glass: createOfficeGlassFacadeTexture(),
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
        <planeGeometry args={[175, 175]} />
        <meshLambertMaterial map={envTex.grass} color="#FFFFFF" />
      </mesh>

      {/* Main Hospital Concrete Campus Plaza / Courtyard Block */}
      <mesh position={[0, -0.29, 2.2]} receiveShadow>
        <boxGeometry args={[30.5, 0.14, 24.4]} />
        <meshLambertMaterial map={envTex.paverPlaza} color="#FFFFFF" />
      </mesh>

      {/* Courtyard Manicured Green Lawn Strips */}
      <mesh position={[-10.4, -0.205, -0.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.4, 13.5]} />
        <meshLambertMaterial map={envTex.courtyardGrass} color="#DCEFD9" />
      </mesh>
      <mesh position={[10.4, -0.205, -0.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.4, 13.5]} />
        <meshLambertMaterial map={envTex.courtyardGrass} color="#DCEFD9" />
      </mesh>

      {/* Sweeping Curved Weathered Asphalt Driveway Loop Around Fountain Courtyard */}
      <mesh position={[0, -0.204, 8.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[21.5, 3.2]} />
        <meshLambertMaterial map={envTex.asphaltDrive} color="#FFFFFF" />
      </mesh>
      {/* Curved Loop Wings Framing the Circular Fountain */}
      <mesh position={[-8.6, -0.204, 12.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 7.6]} />
        <meshLambertMaterial map={envTex.asphaltLot} color="#FFFFFF" />
      </mesh>
      <mesh position={[8.6, -0.204, 12.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 7.6]} />
        <meshLambertMaterial map={envTex.asphaltLot} color="#FFFFFF" />
      </mesh>
      {/* Emergency Red Curb Line under Porte-Cochere */}
      <mesh position={[2.2, -0.185, 6.72]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.8, 0.24]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>

      {/* Central Circular Tiered Stone Water Fountain with Shimmering Water & Jets */}
      <CourtyardWaterFountain waterTex={envTex.water} paverTex={envTex.paverPlaza} />

      {/* Main 2-Lane City Boulevard */}
      <mesh position={[0, -0.26, 18.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 6.6]} />
        <meshLambertMaterial map={roadTex} color="#FFFFFF" />
      </mesh>
      <mesh position={[0, -0.29, 23.6]}>
        <boxGeometry args={[124, 0.14, 3.8]} />
        <meshLambertMaterial map={envTex.paverWalk} color="#FFFFFF" />
      </mesh>

      {/* Cross-Street / Side Avenue */}
      <mesh position={[-18.8, -0.245, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
        <planeGeometry args={[112, 6.4]} />
        <meshLambertMaterial map={roadTex} color="#FFFFFF" />
      </mesh>
      <mesh position={[-18.8, -0.228, 18.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.2, 7.0]} />
        <meshLambertMaterial map={envTex.asphaltLot} color="#E2E8F0" />
      </mesh>

      {/* Pedestrian Zebra Crosswalks (Clean vertical offsets — zero z-fighting) */}
      {[-1.8, -1.1, -0.4, 0.3, 1.0, 1.7].map((zx, i) => (
        <mesh key={i} position={[zx, -0.225, 18.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.38, 5.2]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}
      {[-20.5, -19.8, -19.1, -18.4, -17.7, -17.0].map((zx, i) => (
        <mesh key={`cw2-${i}`} position={[zx, -0.215, 13.6]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.36, 2.2]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      ))}

      {/* Back Service Road behind Hospital */}
      <mesh position={[4, -0.26, -13.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[95, 5.0]} />
        <meshLambertMaterial map={envTex.asphaltRoad} color="#FFFFFF" />
      </mesh>

      {/* Hospital Roadside Monument Sign (Planes 0.035m proud — Zero Z-Fighting) */}
      <group position={[-6.0, -0.2, 14.4]} rotation={[0, 0.18, 0]}>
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

      {/* Dedicated Front-Right Emergency Ambulance Bay (3 Detailed Parked White Ambulances) */}
      <group position={[13.2, -0.2, 8.6]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[9.4, 5.8]} />
          <meshLambertMaterial map={envTex.asphaltLot} color="#E2E8F0" />
        </mesh>
        {[-3.0, 0, 3.0].map((bx, i) => (
          <mesh key={`amb-stripe-${i}`} position={[bx, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.12, 4.9]} />
            <meshBasicMaterial color="#F43F5E" />
          </mesh>
        ))}
        <HospitalAmbulance position={[-2.9, 0.02, 0.2]} rotationY={Math.PI} contactShadowTex={envTex.contactShadow} phaseOffset={0} />
        <HospitalAmbulance position={[0, 0.02, 0.2]} rotationY={Math.PI} contactShadowTex={envTex.contactShadow} phaseOffset={1.1} />
        <HospitalAmbulance position={[2.9, 0.02, 0.2]} rotationY={Math.PI} contactShadowTex={envTex.contactShadow} phaseOffset={2.2} />
      </group>

      {/* 1 Active Ambulance Cruising Smoothly Around the Curved Asphalt Loop */}
      <CruisingCampusAmbulance contactShadowTex={envTex.contactShadow} />

      {/* Left-Side Covered Visitor Parking Canopy with 3 Sculpted Parked Vehicles */}
      <group position={[-12.6, -0.2, 4.6]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[6.4, 9.6]} />
          <meshLambertMaterial map={envTex.asphaltLot} color="#E2E8F0" />
        </mesh>
        {/* Cantilevered Modern White Parking Canopy Roof + Steel Posts */}
        <mesh position={[0, 2.75, 0]} castShadow>
          <boxGeometry args={[5.8, 0.16, 8.8]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.42} metalness={0.12} />
        </mesh>
        {[-3.4, 0, 3.4].map((pz, i) => (
          <mesh key={`pcol-${i}`} position={[-2.5, 1.38, pz]}>
            <cylinderGeometry args={[0.09, 0.11, 2.75, 8]} />
            <meshStandardMaterial color="#64748B" metalness={0.65} roughness={0.3} />
          </mesh>
        ))}
        <CityCar color="#0EA5E9" position={[0.2, 0, -2.7]} rotationY={Math.PI / 2} />
        <CityCar color="#CBD5E1" position={[0.2, 0, 0]} rotationY={Math.PI / 2} />
        <CityCar color="#334155" position={[0.2, 0, 2.7]} rotationY={Math.PI / 2} />
      </group>

      {/* Exterior Visitors Strolling Across the Front Entry Plaza */}
      <StrollingPlazaVisitors />

      {/* Animated Boulevard Traffic */}
      <MovingBoulevardTraffic />

      {/* Modern Streetlamps */}
      <StreetLamp position={[-11.2, -0.22, 15.0]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[15.8, -0.22, 15.0]} rotationY={-Math.PI / 2} />
      <StreetLamp position={[-5.5, -0.22, 22.0]} rotationY={Math.PI / 2} />
      <StreetLamp position={[16.5, -0.22, 22.0]} rotationY={Math.PI / 2} />
      <StreetLamp position={[-15.2, -0.22, -7.2]} rotationY={Math.PI} />

      {/* 24 Varied Textured Urban Background Buildings (Brick, Precast Concrete, Limestone Balconies, Glass) */}
      {CITY_BUILDINGS.map((b, idx) => {
        const [w, h, d] = b.size;
        const tex = facadeTextures[b.variant];
        return (
          <group key={idx} position={[b.pos[0], -0.28, b.pos[2]]}>
            <mesh position={[0, h / 2, 0]} scale={[w, h, d]} geometry={ENV_BOX_UNIT}>
              <meshLambertMaterial map={tex} color="#FFFFFF" />
            </mesh>
            {/* Parapet Coping Trim */}
            <mesh
              position={[0, h + 0.18, 0]}
              scale={[w + 0.28, 0.36, d + 0.28]}
              geometry={ENV_BOX_UNIT}
            >
              <meshLambertMaterial color="#E2E8F0" />
            </mesh>
            {/* Optional Stepped Commercial Tower Crown */}
            {b.steppedCrown && (
              <mesh
                position={[0, h + 1.45, 0]}
                scale={[w * 0.72, 2.4, d * 0.72]}
                geometry={ENV_BOX_UNIT}
              >
                <meshLambertMaterial map={tex} color="#F1F5F9" />
              </mesh>
            )}
            {/* Optional Rooftop HVAC Penthouse */}
            {b.rooftopHvac && (
              <mesh
                position={[w * 0.16, h + 0.75, -d * 0.12]}
                scale={[w * 0.34, 0.85, d * 0.3]}
                geometry={ENV_BOX_UNIT}
              >
                <meshLambertMaterial color="#CBD5E1" />
              </mesh>
            )}
            {/* Optional Ground-Floor Pharmacy / Retail Awning */}
            {b.awningColor && (
              <mesh
                position={[0, 2.2, d / 2 + 0.42]}
                scale={[w * 0.78, 0.22, 0.85]}
                geometry={ENV_BOX_UNIT}
              >
                <meshLambertMaterial color={b.awningColor} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 28 Lush Multi-Cluster Broadleaf Trees + 6 Cypresses + 6 Hedges + 8 Garden Bollards (Instanced!) */}
      <InstancedCampusLandscape
        foliageTex={envTex.foliage}
        barkTex={envTex.bark}
        contactShadowTex={envTex.contactShadow}
      />
    </group>
  );
}

export default memo(HospitalEnvironment);
