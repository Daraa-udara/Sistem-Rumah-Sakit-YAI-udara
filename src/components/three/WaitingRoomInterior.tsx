"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";
import {
  createBrushedMetalTexture,
  createClinicalTerrazzoTexture,
  createConcretePaverTexture,
  createContactShadowTexture,
  createFacadeCladdingTexture,
  createFloorDecalTexture,
  createFoliageTexture,
  createFrontdeskScreenTexture,
  createGrassTexture,
  createHvacVentTexture,
  createMarbleCounterTexture,
  createOakWoodTexture,
  createRoofMembraneTexture,
  createSandstoneTexture,
  createSeatFabricTexture,
  createSolarPanelTexture,
  createTerrazzoRoughnessTexture,
  createZoneCarpetTexture,
} from "./proceduralTextures";

/**
 * Shared 1 unit = 1 meter spatial layout constants for the Modern 3D Hospital Pavilion.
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

/* -------------------------------------------------------------------------- */
/* Procedural Architectural Canvas Textures (Zero External Network Fetches)   */
/* -------------------------------------------------------------------------- */

function createUpperWingGlassTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#7DD3FC");
  grad.addColorStop(0.42, "#29A3DF");
  grad.addColorStop(1, "#0C4A6E");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural interior depth silhouettes (ceiling light bands + Venetian blinds per bay)
  for (let bay = 0; bay < 8; bay++) {
    const bx = bay * 64 + 5;
    const bw = 54;
    // Warm recessed hospital ward ceiling light strip behind glass
    ctx.fillStyle = bay % 3 === 0 ? "rgba(254, 243, 199, 0.34)" : "rgba(224, 242, 254, 0.22)";
    ctx.fillRect(bx + 6, 18, bw - 12, 10);
    // Subtle translucent interior blind slats on alternating rooms
    if (bay % 2 === 0) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
      for (let sy = 14; sy < h * 0.42; sy += 8) {
        ctx.fillRect(bx, sy, bw, 3);
      }
    }
    // Lower frosted clinical spandrel glass tint
    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.fillRect(bx, h * 0.71, bw, h * 0.26);
  }

  // Diagonal architectural sky glare reflections
  ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
  for (let i = -1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 110, h);
    ctx.lineTo(i * 110 + 44, h);
    ctx.lineTo(i * 110 + 132, 0);
    ctx.lineTo(i * 110 + 88, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Brushed metallic aluminum curtain-wall mullions + shadow lips
  for (let x = 0; x <= w; x += 64) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
    ctx.fillRect(x + 3, 0, 3, h);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(x - 3, 0, 6, h);
  }
  ctx.fillStyle = "rgba(15, 23, 42, 0.25)";
  ctx.fillRect(0, h * 0.68 + 6, w, 3);
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(0, h * 0.68, w, 6);
  ctx.fillRect(0, 0, w, 9);
  ctx.fillRect(0, h - 9, w, 9);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelipadTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const s = 256;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // Textured anti-skid tarmac pad with concrete expansion seams
  ctx.fillStyle = "#475569";
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 950; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(226, 232, 240, 0.12)" : "rgba(15, 23, 42, 0.20)";
    ctx.fillRect((i * 53) % s, (i * 97) % s, 2, 2);
  }
  ctx.strokeStyle = "rgba(30, 41, 59, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s / 2, 0);
  ctx.lineTo(s / 2, s);
  ctx.moveTo(0, s / 2);
  ctx.lineTo(s, s / 2);
  ctx.stroke();

  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 100, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 84, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(87, 73, 19, 110);
  ctx.fillRect(150, 73, 19, 110);
  ctx.fillRect(87, 118, 82, 19);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFacadeBannerTexture(
  title: string,
  subtitle: string,
  bg = "#0F172A",
  accent = "#0284C7",
): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 1024;
  const h = 192;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp medical emblem box on left
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(28, 36, 112, 112);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(71, 54, 26, 76);
  ctx.fillRect(46, 79, 76, 26);

  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 14, w, 14);

  // Auto-fit title font size so long hospital titles NEVER clip off the right edge
  const textX = 168;
  const maxTextW = w - textX - 36;
  let titleSize = 56;
  ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(title).width > maxTextW && titleSize > 32) {
    titleSize -= 2;
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(title, textX, 98, maxTextW);

  let subSize = 27;
  ctx.font = `700 ${subSize}px ui-monospace, monospace`;
  while (ctx.measureText(subtitle).width > maxTextW && subSize > 18) {
    subSize -= 1;
    ctx.font = `700 ${subSize}px ui-monospace, monospace`;
  }
  ctx.fillStyle = "#BAE6FD";
  ctx.fillText(subtitle, textX + 2, 142, maxTextW);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createReceptionWallTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // Warm architectural oak slat backdrop
  ctx.fillStyle = "#DFBA8F";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(120, 74, 34, 0.14)";
  for (let x = 0; x < w; x += 22) {
    ctx.fillRect(x, 0, 5, h);
  }

  // Clean frosted dark slate reception plaque centered on the oak wall
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(36, 46, w - 72, 144);
  ctx.fillStyle = "#0284C7";
  ctx.fillRect(36, 182, w - 72, 8);

  // Medical cross icon
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(62, 82, 54, 54);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(83, 92, 12, 34);
  ctx.fillRect(72, 103, 34, 12);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 32px system-ui, -apple-system, sans-serif";
  ctx.fillText("FRONTDESK TRIAGE", 136, 108);
  ctx.fillStyle = "#7DD3FC";
  ctx.font = "700 18px ui-monospace, monospace";
  ctx.fillText("WATCHGUARD · 24/7 NURSE STATION", 136, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createQueueBoardTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#0284C7";
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("NOW SERVING · WATCHGUARD WAITING QUEUE", 18, 30);

  const rows = [
    { bay: "ZONE A", label: "CARDIOLOGY PRIORITY", color: "#38BDF8", val: "A1–A4" },
    { bay: "ZONE B", label: "GENERAL OBSERVATION", color: "#A78BFA", val: "B1–B4" },
    { bay: "ER BAY", label: "PHYSICIAN READY", color: "#34D399", val: "OPEN" },
  ];
  rows.forEach((r, i) => {
    const y = 72 + i * 56;
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(18, y, w - 36, 44);
    ctx.fillStyle = r.color;
    ctx.fillRect(18, y, 8, 44);
    ctx.font = "700 18px ui-monospace, monospace";
    ctx.fillText(r.bay, 38, y + 28);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillText(r.label, 142, y + 28);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "right";
    ctx.font = "700 18px ui-monospace, monospace";
    ctx.fillText(r.val, w - 34, y + 28);
    ctx.textAlign = "left";
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* -------------------------------------------------------------------------- */
/* Architectural Cutaway Upper Building (2nd-Floor Wing, Canopy, Helipad)     */
/* Caches materials once and early-exits useFrame once settled for max FPS    */
/* -------------------------------------------------------------------------- */

const CutawayHospitalUpperShell = memo(function CutawayHospitalUpperShell({
  open,
  glassTex,
  helipadTex,
  canopySignTex,
  towerSignTex,
  claddingTex,
  sandstoneTex,
  roofTex,
  oakTex,
  metalTex,
  solarTex,
  hvacTex,
  roofGrassTex,
  foliageTex,
}: {
  open: boolean;
  glassTex?: THREE.CanvasTexture;
  helipadTex?: THREE.CanvasTexture;
  canopySignTex?: THREE.CanvasTexture;
  towerSignTex?: THREE.CanvasTexture;
  claddingTex?: THREE.CanvasTexture;
  sandstoneTex?: THREE.CanvasTexture;
  roofTex?: THREE.CanvasTexture;
  oakTex?: THREE.CanvasTexture;
  metalTex?: THREE.CanvasTexture;
  solarTex?: THREE.CanvasTexture;
  hvacTex?: THREE.CanvasTexture;
  roofGrassTex?: THREE.CanvasTexture;
  foliageTex?: THREE.CanvasTexture;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const cedarFinsRef = useRef<THREE.InstancedMesh>(null);
  const matsRef = useRef<{ mat: THREE.Material; baseOpacity: number }[]>([]);
  const opacityRef = useRef(open ? 0 : 1);
  const settledRef = useRef(false);

  // Place 24 vertical light cedar architectural fins across 2nd & 3rd floor wings in 1 single draw call
  useEffect(() => {
    const inst = cedarFinsRef.current;
    if (!inst) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    const wingXs = [-6.0, -5.5, -5.0, -4.5, -4.0, -3.5, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];
    for (const fy of [5.85, 9.45]) {
      for (const fx of wingXs) {
        dummy.position.set(fx, fy, 4.05);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  }, []);

  // Collect all unique materials once on mount (zero per-frame scene traversal)
  useEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;
    const seen = new Set<THREE.Material>();
    const list: { mat: THREE.Material; baseOpacity: number }[] = [];
    grp.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const raw = (obj as THREE.Mesh).material;
        const arr = Array.isArray(raw) ? raw : [raw];
        for (const m of arr) {
          if (m && !seen.has(m)) {
            seen.add(m);
            const baseOpacity = (m.userData.baseOpacity as number | undefined) ?? 1;
            list.push({ mat: m, baseOpacity });
          }
        }
      }
    });
    matsRef.current = list;
    grp.position.y = open ? 9.5 : 0;
    opacityRef.current = open ? 0 : 1;
    grp.visible = !open;
    settledRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    settledRef.current = false;
  }, [open]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp || settledRef.current) return;

    const dt = Math.min(delta, 0.1);
    const targetY = open ? 9.5 : 0;
    const targetOpacity = open ? 0 : 1;

    grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 5.0, dt);
    opacityRef.current = THREE.MathUtils.damp(opacityRef.current, targetOpacity, 5.8, dt);

    const done =
      Math.abs(grp.position.y - targetY) < 0.01 &&
      Math.abs(opacityRef.current - targetOpacity) < 0.005;

    if (done) {
      grp.position.y = targetY;
      opacityRef.current = targetOpacity;
      settledRef.current = true;
    }

    grp.visible = opacityRef.current > 0.02;
    const mats = matsRef.current;
    for (let i = 0; i < mats.length; i++) {
      const { mat, baseOpacity } = mats[i];
      const nextOpacity = baseOpacity * opacityRef.current;
      mat.opacity = nextOpacity;
      mat.transparent = nextOpacity < 0.99 || baseOpacity < 1;
    }
  });

  return (
    <group ref={groupRef}>
      {/* ---------- Ground-Floor Tall White Colonnade Pillars (framing panoramic waiting pavilion) ---------- */}
      {[-6.46, -4.3, -2.15, 2.15, 4.3, 6.46].map((cx, i) => (
        <mesh key={`fcol-${i}`} position={[cx, 1.9, 5.45]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 3.82, 0.38]} />
          <meshStandardMaterial map={claddingTex} color="#FFFFFF" roughness={0.38} metalness={0.06} />
        </mesh>
      ))}
      {[-6.46, 6.46].map((wx, sIdx) => (
        <group key={`upper-sidewall-${sIdx}`} position={[wx, 0, -0.15]}>
          <mesh position={[0, 2.32, 0]}>
            <boxGeometry args={[0.08, 2.86, 10.6]} />
            <meshStandardMaterial
              color="#BAE6FD"
              transparent
              opacity={0.32}
              roughness={0.14}
              userData={{ baseOpacity: 0.32 }}
            />
          </mesh>
          {[-3.4, -1.1, 1.1, 3.4].map((mz, mIdx) => (
            <mesh key={`usm-${mIdx}`} position={[0, 2.32, mz]}>
              <boxGeometry args={[0.14, 2.88, 0.12]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.4} roughness={0.32} />
            </mesh>
          ))}
        </group>
      ))}

      {/* ---------- Ground-Floor Front Glazed Lobby Wall & Sliding Doors (z = +5.28) ---------- */}
      <mesh position={[-4.2, 1.9, 5.28]}>
        <boxGeometry args={[4.4, 3.6, 0.08]} />
        <meshStandardMaterial
          color="#BAE6FD"
          roughness={0.14}
          metalness={0.22}
          transparent
          opacity={0.55}
          userData={{ baseOpacity: 0.55 }}
        />
      </mesh>
      <mesh position={[4.2, 1.9, 5.28]}>
        <boxGeometry args={[4.4, 3.6, 0.08]} />
        <meshStandardMaterial
          color="#BAE6FD"
          roughness={0.14}
          metalness={0.22}
          transparent
          opacity={0.55}
          userData={{ baseOpacity: 0.55 }}
        />
      </mesh>
      <mesh position={[-0.95, 1.35, 5.32]}>
        <boxGeometry args={[1.75, 2.65, 0.07]} />
        <meshStandardMaterial
          color="#E0F2FE"
          roughness={0.12}
          metalness={0.15}
          transparent
          opacity={0.62}
          userData={{ baseOpacity: 0.62 }}
        />
      </mesh>
      <mesh position={[0.95, 1.35, 5.32]}>
        <boxGeometry args={[1.75, 2.65, 0.07]} />
        <meshStandardMaterial
          color="#E0F2FE"
          roughness={0.12}
          metalness={0.15}
          transparent
          opacity={0.62}
          userData={{ baseOpacity: 0.62 }}
        />
      </mesh>
      <mesh position={[0, 3.2, 5.28]}>
        <boxGeometry args={[3.9, 1.0, 0.08]} />
        <meshStandardMaterial
          color="#7DD3FC"
          roughness={0.18}
          metalness={0.2}
          transparent
          opacity={0.6}
          userData={{ baseOpacity: 0.6 }}
        />
      </mesh>
      {[-6.35, -4.2, -2.0, 0, 2.0, 4.2, 6.35].map((mx, i) => (
        <mesh key={`fm-${i}`} position={[mx, 1.9, 5.32]}>
          <boxGeometry args={[0.14, 3.75, 0.16]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.35} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 2.72, 5.33]}>
        <boxGeometry args={[12.9, 0.14, 0.16]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.35} roughness={0.32} />
      </mesh>

      {/* ---------- Ground-Floor Roof Slab & Architectural Parapet (y = 3.85) ---------- */}
      <mesh position={[0, 3.85, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[13.6, 0.34, 11.4]} />
        <meshStandardMaterial map={roofTex} color="#FFFFFF" roughness={0.55} metalness={0.05} />
      </mesh>
      <mesh position={[0, 3.74, 5.7]}>
        <boxGeometry args={[13.64, 0.12, 0.06]} />
        <meshStandardMaterial color="#0284C7" roughness={0.3} />
      </mesh>
      <mesh position={[0, 4.22, 5.56]}>
        <boxGeometry args={[13.5, 0.42, 0.18]} />
        <meshStandardMaterial map={claddingTex} color="#F1F5F9" roughness={0.48} />
      </mesh>
      <mesh position={[-6.7, 4.22, 2.8]}>
        <boxGeometry args={[0.18, 0.42, 5.6]} />
        <meshStandardMaterial map={claddingTex} color="#F1F5F9" roughness={0.48} />
      </mesh>
      <mesh position={[6.7, 4.22, 2.8]}>
        <boxGeometry args={[0.18, 0.42, 5.6]} />
        <meshStandardMaterial map={claddingTex} color="#F1F5F9" roughness={0.48} />
      </mesh>

      {/* ---------- Cantilevered Ambulance / Drop-Off Porte-Cochere Canopy ---------- */}
      <group>
        <mesh position={[0.4, 3.68, 7.15]} castShadow receiveShadow>
          <boxGeometry args={[10.4, 0.34, 3.6]} />
          <meshStandardMaterial map={roofTex} color="#FFFFFF" roughness={0.45} metalness={0.08} />
        </mesh>
        <mesh position={[0.4, 3.47, 7.15]}>
          <boxGeometry args={[10.0, 0.05, 3.3]} />
          <meshStandardMaterial map={oakTex} color="#FFFFFF" roughness={0.68} />
        </mesh>
        {/* Canopy Fascia Sign — Clean 0.07m proud offset in front of canopy edge */}
        <mesh position={[0.4, 3.74, 9.02]}>
          <boxGeometry args={[7.8, 1.16, 0.12]} />
          <meshStandardMaterial color="#0F172A" roughness={0.4} />
        </mesh>
        <mesh position={[0.4, 3.74, 9.14]}>
          <planeGeometry args={[7.56, 1.06]} />
          <meshBasicMaterial map={canopySignTex} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        {/* Architectural Steel Support Columns under Canopy */}
        {[-4.2, 5.0].map((cx, i) => (
          <group key={`ccol-${i}`} position={[cx, 0, 8.55]}>
            <mesh position={[0, 1.75, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.2, 3.55, 10]} />
              <meshStandardMaterial map={metalTex} color="#FFFFFF" metalness={0.42} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.26, 0.28, 0.5, 10]} />
              <meshStandardMaterial map={metalTex} color="#94A3B8" roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ---------- 2nd & 3rd Story Sunlit White Architectural Hospital Building ---------- */}
      {/* Instanced Vertical Light Cedar Architectural Sun-Shading Fins (24 fins = 1 draw call!) */}
      <instancedMesh ref={cedarFinsRef} args={[undefined, undefined, 24]}>
        <boxGeometry args={[0.09, 2.75, 0.24]} />
        <meshStandardMaterial map={oakTex} color="#F2D2AC" roughness={0.62} />
      </instancedMesh>

      {/* Level 2 Main White Cantilevered Floor Slab & Architectural Soffit (y = 7.45) */}
      <mesh position={[0, 7.45, -0.55]} castShadow receiveShadow>
        <boxGeometry args={[14.8, 0.34, 9.6]} />
        <meshStandardMaterial map={claddingTex} color="#FFFFFF" roughness={0.4} metalness={0.05} />
      </mesh>
      <mesh position={[0, 7.26, 4.26]}>
        <boxGeometry args={[14.84, 0.08, 0.06]} />
        <meshStandardMaterial color="#0284C7" roughness={0.3} />
      </mesh>

      {/* Level 3 Main White Cantilevered Roof Slab & Sharp Parapet Coping (y = 11.05) */}
      <mesh position={[0, 11.05, -0.85]} castShadow receiveShadow>
        <boxGeometry args={[14.6, 0.36, 9.0]} />
        <meshStandardMaterial map={roofTex} color="#FFFFFF" roughness={0.44} metalness={0.05} />
      </mesh>
      <mesh position={[0, 11.38, 3.55]}>
        <boxGeometry args={[14.65, 0.34, 0.22]} />
        <meshStandardMaterial map={claddingTex} color="#F8FAFC" roughness={0.42} />
      </mesh>
      <mesh position={[0, 11.38, -5.25]}>
        <boxGeometry args={[14.65, 0.34, 0.22]} />
        <meshStandardMaterial map={claddingTex} color="#F8FAFC" roughness={0.42} />
      </mesh>

      {/* Projecting Left & Right Upper Wings (Levels 2 & 3) in Warm Champagne-Sandstone + Mullioned Glass */}
      {[-4.7, 4.7].map((wx, wIdx) => (
        <group key={`upper-wing-${wIdx}`} position={[wx, 0, -0.8]}>
          {/* 2nd Floor Wing Body */}
          <mesh position={[0, 5.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 3.25, 8.6]} />
            <meshStandardMaterial map={sandstoneTex} color="#FFFFFF" roughness={0.56} metalness={0.04} />
          </mesh>
          {/* 3rd Floor Wing Body */}
          <mesh position={[0, 9.28, -0.2]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 3.25, 8.2]} />
            <meshStandardMaterial map={sandstoneTex} color="#FFFFFF" roughness={0.56} metalness={0.04} />
          </mesh>
          {/* Large Mullioned Sky-Blue Reflective Ribbon Windows (L2 & L3 Front + Outer Side) */}
          {[5.75, 9.32].map((wy, fIdx) => (
            <group key={`win-${fIdx}`}>
              <mesh position={[0, wy, fIdx === 0 ? 4.35 : 3.95]}>
                <planeGeometry args={[3.7, 2.15]} />
                <meshStandardMaterial
                  map={glassTex}
                  roughness={0.18}
                  metalness={0.28}
                  polygonOffset
                  polygonOffsetFactor={-1}
                />
              </mesh>
              <mesh
                position={[wIdx === 0 ? -2.25 : 2.25, wy, fIdx === 0 ? 0 : -0.2]}
                rotation={[0, wIdx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]}
              >
                <planeGeometry args={[6.8, 2.15]} />
                <meshStandardMaterial
                  map={glassTex}
                  roughness={0.18}
                  metalness={0.28}
                  polygonOffset
                  polygonOffsetFactor={-1}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Elevated Central Glass Atrium Core (Levels 2 & 3 rising cleanly to y = 12.25) */}
      <group position={[0, 0, -0.9]}>
        <mesh position={[0, 7.95, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.2, 8.0, 8.2]} />
          <meshStandardMaterial map={claddingTex} color="#FFFFFF" roughness={0.38} metalness={0.06} />
        </mesh>
        {/* Full-Height Panoramic Sky-Blue Atrium Curtain Wall */}
        <mesh position={[0, 7.85, 4.16]}>
          <planeGeometry args={[4.6, 7.1]} />
          <meshStandardMaterial
            map={glassTex}
            roughness={0.14}
            metalness={0.32}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
        {/* Elevated Atrium Crown Canopy Slab */}
        <mesh position={[0, 12.12, 0.25]} castShadow>
          <boxGeometry args={[5.9, 0.34, 8.9]} />
          <meshStandardMaterial map={claddingTex} color="#FFFFFF" roughness={0.38} />
        </mesh>
        {/* Illuminated WatchGuard Hospital Crown Signboard (0.06m proud — zero z-fighting) */}
        <mesh position={[0, 12.78, 4.42]}>
          <boxGeometry args={[7.8, 1.12, 0.18]} />
          <meshStandardMaterial color="#0F172A" roughness={0.35} />
        </mesh>
        <mesh position={[0, 12.78, 4.56]}>
          <planeGeometry args={[7.5, 1.0]} />
          <meshBasicMaterial map={towerSignTex} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        {/* Dimensional Red Medical Cross Emblem Crown */}
        <group position={[0, 11.1, 4.35]}>
          <mesh>
            <boxGeometry args={[1.5, 1.5, 0.14]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.12]}>
            <boxGeometry args={[1.05, 0.32, 0.09]} />
            <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.42} />
          </mesh>
          <mesh position={[0, 0, 0.12]}>
            <boxGeometry args={[0.32, 1.05, 0.09]} />
            <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.42} />
          </mesh>
        </group>
        {/* Atrium Rooftop Skylight Lantern */}
        <mesh position={[0, 12.48, -0.8]}>
          <boxGeometry args={[3.6, 0.42, 4.2]} />
          <meshStandardMaterial color="#BAE6FD" roughness={0.14} metalness={0.3} />
        </mesh>
      </group>

      {/* Open Exterior Side Steel Fire/Access Staircase on Right Wing (x = +7.35) */}
      <group position={[7.35, 0, -1.6]}>
        {/* Vertical Structural Steel Stringer Posts */}
        {[-1.5, 1.5].map((sz, i) => (
          <mesh key={`sp-${i}`} position={[0.45, 5.4, sz]}>
            <boxGeometry args={[0.1, 10.8, 0.1]} />
            <meshStandardMaterial map={metalTex} color="#94A3B8" metalness={0.72} roughness={0.28} />
          </mesh>
        ))}
        {/* Landings & Angled Stair Flights for Floors 1 -> 2 -> 3 */}
        {[3.85, 7.45].map((ly, i) => (
          <group key={`st-${i}`}>
            <mesh position={[0.15, ly, 0]}>
              <boxGeometry args={[0.95, 0.12, 3.2]} />
              <meshStandardMaterial map={metalTex} color="#CBD5E1" metalness={0.6} roughness={0.32} />
            </mesh>
            {/* Handrail Guard */}
            <mesh position={[0.58, ly + 0.55, 0]}>
              <boxGeometry args={[0.05, 0.95, 3.1]} />
              <meshStandardMaterial color="#64748B" metalness={0.65} roughness={0.3} transparent opacity={0.5} userData={{ baseOpacity: 0.5 }} />
            </mesh>
            {/* Diagonal Flight Stringer */}
            <mesh position={[0.2, ly - 1.8, 0]} rotation={[0.78, 0, 0]}>
              <boxGeometry args={[0.75, 0.12, 4.7]} />
              <meshStandardMaterial map={metalTex} color="#94A3B8" metalness={0.65} roughness={0.32} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rooftop HVAC Mechanical Penthouse & Angled Solar Array on 3rd-Floor Roof */}
      <mesh position={[-4.5, 11.68, -2.0]}>
        <boxGeometry args={[3.4, 0.95, 2.4]} />
        <meshStandardMaterial map={hvacTex} color="#FFFFFF" roughness={0.55} />
      </mesh>
      {[3.4, 4.8, 6.2].map((sx, i) => (
        <mesh key={`sol-${i}`} position={[sx, 11.38, -1.8]} rotation={[0.32, 0, 0]}>
          <boxGeometry args={[1.15, 0.06, 2.2]} />
          <meshStandardMaterial map={solarTex} color="#FFFFFF" metalness={0.45} roughness={0.22} />
        </mesh>
      ))}

      {/* Front-Left 2nd-Floor Sun Terrace Green Planter Bed */}
      <group position={[-4.6, 4.06, 4.2]}>
        <mesh>
          <boxGeometry args={[3.8, 0.24, 1.4]} />
          <meshStandardMaterial map={claddingTex} color="#E2E8F0" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <boxGeometry args={[3.5, 0.08, 1.15]} />
          <meshStandardMaterial map={roofGrassTex} color="#A6DFB0" roughness={0.88} />
        </mesh>
        {[-1.1, 0, 1.1].map((gx, i) => (
          <mesh key={`bush-${i}`} position={[gx, 0.35, 0]}>
            <sphereGeometry args={[0.34, 8, 6]} />
            <meshStandardMaterial map={foliageTex} color="#4D9A6A" roughness={0.82} />
          </mesh>
        ))}
      </group>

      {/* Optional Front-Right Rooftop Helipad Terrace on 3rd Floor East Wing */}
      <group position={[4.7, 11.24, 1.3]}>
        <mesh receiveShadow>
          <cylinderGeometry args={[1.65, 1.72, 0.12, 22]} />
          <meshStandardMaterial color="#64748B" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.55, 22]} />
          <meshStandardMaterial map={helipadTex} roughness={0.65} polygonOffset polygonOffsetFactor={-1} />
        </mesh>
      </group>
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Interior Clinical Equipment & Furniture                                    */
/* -------------------------------------------------------------------------- */

/** Sculpted Wall-Mounted Smart AI Dome/PTZ Camera with Pulsing LED Ring & Alert-Reactive Volumetric Frustum */
function SmartCctvCamera({
  position,
  rotationY,
  emphasized = false,
  alertRed = false,
}: {
  position: [number, number, number];
  rotationY: number;
  emphasized?: boolean;
  alertRed?: boolean;
}) {
  const ledRingRef = useRef<THREE.MeshStandardMaterial>(null);
  const coneMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const scanRingRef = useRef<THREE.Mesh>(null);

  const tintHex = alertRed ? "#FF3B5C" : "#00E5FF";

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * (alertRed ? 6.5 : 2.6));
    if (ledRingRef.current) {
      ledRingRef.current.emissiveIntensity = alertRed ? 1.5 + pulse * 1.4 : 1.0 + pulse * 0.9;
    }
    if (coneMatRef.current) {
      const baseOp = alertRed ? 0.14 : emphasized ? 0.15 : 0.06;
      coneMatRef.current.opacity = baseOp + pulse * 0.025;
    }
    if (scanRingRef.current) {
      const wave = (t * (alertRed ? 1.1 : 0.55)) % 1;
      scanRingRef.current.position.z = 0.45 + wave * 4.4;
      const sc = 0.18 + wave * 1.0;
      scanRingRef.current.scale.set(sc, sc, 1);
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Sculpted Brushed-Steel Wall Baseplate */}
      <mesh>
        <cylinderGeometry args={[0.11, 0.125, 0.06, 18]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.7} roughness={0.26} />
      </mesh>
      {/* Articulated Gooseneck Arm */}
      <mesh position={[0, -0.02, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.036, 0.24, 12]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.24} />
      </mesh>
      {/* Sleek Matte-White Rounded Smart AI Dome Housing */}
      <group position={[0, -0.06, 0.27]} rotation={[0.46, 0, 0]}>
        {/* Sculpted White Bullet/Dome Enclosure */}
        <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.115, 0.135, 0.24, 22]} />
          <meshStandardMaterial color="#F8FAFC" metalness={0.14} roughness={0.24} />
        </mesh>
        {/* Brushed Aluminum Trim Collar */}
        <mesh position={[0, 0, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.105, 0.115, 0.035, 22]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.72} roughness={0.22} />
        </mesh>
        {/* Dark Optical Glass Hemisphere Dome (Fast glossy StandardMaterial instead of heavy Physical clearcoat) */}
        <mesh position={[0, 0, 0.13]}>
          <sphereGeometry args={[0.088, 14, 12]} />
          <meshStandardMaterial color="#0B1220" roughness={0.08} metalness={0.35} />
        </mesh>
        {/* Pulsing Glowing Status LED Ring */}
        <mesh position={[0, 0, 0.135]}>
          <torusGeometry args={[0.094, 0.011, 10, 26]} />
          <meshStandardMaterial
            ref={ledRingRef}
            color={tintHex}
            emissive={tintHex}
            emissiveIntensity={1.6}
          />
        </mesh>
        {/* Volumetric Additive AI Scanning Frustum Cone */}
        <mesh position={[0, 0, 2.65]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[2.1, 4.9, 24, 1, true]} />
          <meshBasicMaterial
            ref={coneMatRef}
            color={tintHex}
            transparent
            opacity={emphasized ? 0.15 : 0.06}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {/* Traveling Volumetric Scan Pulse Ring Inside Frustum (Active in AI Detection & Alert) */}
        {(emphasized || alertRed) && (
          <mesh ref={scanRingRef} position={[0, 0, 1.5]}>
            <ringGeometry args={[1.65, 1.76, 28]} />
            <meshBasicMaterial
              color={tintHex}
              transparent
              opacity={alertRed ? 0.42 : 0.36}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

/** Sleek Center Overhead Pendant Matte-White AI Dome Camera Mounted on Cantilever Boom */
function PendantCeilingAiDome({
  emphasized = false,
  alertRed = false,
}: {
  emphasized?: boolean;
  alertRed?: boolean;
}) {
  const ledRef = useRef<THREE.MeshStandardMaterial>(null);
  const coneRef = useRef<THREE.MeshBasicMaterial>(null);
  const tintHex = alertRed ? "#FF3B5C" : "#00E5FF";

  useFrame((state) => {
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (alertRed ? 6.5 : 2.6));
    if (ledRef.current) {
      ledRef.current.emissiveIntensity = alertRed ? 1.5 + pulse * 1.4 : 1.0 + pulse * 0.8;
    }
    if (coneRef.current) {
      const base = alertRed ? 0.12 : emphasized ? 0.13 : 0.045;
      coneRef.current.opacity = base + pulse * 0.02;
    }
  });

  return (
    <group>
      {/* Slim Anodized Cantilever Boom Extending from Back Wall Over Central Aisle */}
      <mesh position={[0, 3.46, -3.55]} castShadow>
        <boxGeometry args={[0.09, 0.06, 3.5]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.72} roughness={0.26} />
      </mesh>
      {/* Pendant Drop Stem + Sculpted Matte-White AI Dome at [0, 3.05, -1.85] */}
      <group position={[0, 3.05, -1.85]}>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.032, 0.038, 0.44, 14]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.65} roughness={0.26} />
        </mesh>
        <mesh castShadow>
          <cylinderGeometry args={[0.21, 0.15, 0.16, 26]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.25} metalness={0.1} />
        </mesh>
        <mesh position={[0, -0.09, 0]}>
          <sphereGeometry args={[0.115, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55]} />
          <meshStandardMaterial color="#0B1220" roughness={0.08} metalness={0.35} />
        </mesh>
        <mesh position={[0, -0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.126, 0.012, 10, 26]} />
          <meshStandardMaterial
            ref={ledRef}
            color={tintHex}
            emissive={tintHex}
            emissiveIntensity={1.5}
          />
        </mesh>
        {/* Soft Wide-Angle Downward Volumetric Scan Cone */}
        <mesh position={[0, -1.52, 0.8]} rotation={[-0.45, 0, 0]}>
          <coneGeometry args={[2.55, 3.1, 28, 1, true]} />
          <meshBasicMaterial
            ref={coneRef}
            color={tintHex}
            transparent
            opacity={0.05}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Freestanding Brushed-Metal Hospital Hand-Sanitizer Dispenser Stand */
function HandSanitizerStand({
  position,
  contactShadowTex,
}: {
  position: [number, number, number];
  contactShadowTex?: THREE.CanvasTexture;
}) {
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <planeGeometry args={[0.7, 0.7]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.75} />
      </mesh>
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.05, 16]} />
        <meshStandardMaterial color="#64748B" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.036, 1.2, 10]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.75} roughness={0.25} />
      </mesh>
      {/* Drip tray */}
      <mesh position={[0, 0.96, 0.08]}>
        <boxGeometry args={[0.16, 0.02, 0.14]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Touchless dispenser body */}
      <mesh position={[0, 1.15, 0.06]} castShadow>
        <boxGeometry args={[0.16, 0.28, 0.12]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.18, 0.125]}>
        <planeGeometry args={[0.08, 0.12]} />
        <meshBasicMaterial color="#0EA5E9" />
      </mesh>
    </group>
  );
}

/** Structural 2-Seat Tandem Hospital Waiting Bench Beam Frame + Grounded Contact Shadow */
const TANDEM_BENCH_CENTERS: [number, number][] = [
  [-2.975, -1.5], // A1 + A2
  [-2.975, 1.55], // A3 + A4
  [2.975, -1.5], // B1 + B2
  [2.975, 1.55], // B3 + B4
];

function TandemBenchFrames({ contactShadowTex }: { contactShadowTex?: THREE.CanvasTexture }) {
  return (
    <group>
      {TANDEM_BENCH_CENTERS.map(([bx, bz], idx) => (
        <group key={`bench-${idx}`} position={[bx, 0, bz]}>
          {/* Soft grounded AO contact shadow beneath entire 2-seat bench */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0.05]}>
            <planeGeometry args={[3.75, 1.38]} />
            <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.8} />
          </mesh>
          {/* Main Powder-Coated Horizontal Steel Crossbeam */}
          <mesh position={[0, 0.34, -0.02]} castShadow>
            <boxGeometry args={[2.95, 0.075, 0.12]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.32} />
          </mesh>
          {/* Three Die-Cast Brushed Aluminum Legs (Left, Center, Right) */}
          {[-1.35, 0, 1.35].map((lx, lIdx) => (
            <group key={lIdx} position={[lx, 0, -0.02]}>
              <mesh position={[0, 0.18, 0]}>
                <cylinderGeometry args={[0.036, 0.044, 0.34, 8]} />
                <meshStandardMaterial color="#CBD5E1" metalness={0.78} roughness={0.24} />
              </mesh>
              {/* Curved floor runner foot */}
              <mesh position={[0, 0.025, 0.02]}>
                <boxGeometry args={[0.07, 0.042, 0.68]} />
                <meshStandardMaterial color="#94A3B8" metalness={0.72} roughness={0.28} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

const WaitingSeatMesh = memo(function WaitingSeatMesh({
  seatId,
  x,
  z,
  hex,
  fabricTex,
}: {
  seatId: string;
  x: number;
  z: number;
  hex: string;
  fabricTex?: THREE.CanvasTexture;
}) {
  return (
    <group position={[x, 0, z]}>
      {/* Sculpted Brushed-Steel Under-Seat Saddle Cradle */}
      <mesh position={[0, 0.385, 0.02]}>
        <boxGeometry args={[0.76, 0.045, 0.56]} />
        <meshStandardMaterial color="#64748B" metalness={0.65} roughness={0.28} />
      </mesh>
      {/* Ergonomic Cushioned Seat Pad with Stitched Upholstery */}
      <mesh position={[0, 0.45, 0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.86, 0.11, 0.72]} />
        <meshStandardMaterial map={fabricTex} color="#E6F0FA" roughness={0.62} metalness={0.04} />
      </mesh>
      {/* Rounded Front Waterfall Seat Edge */}
      <mesh position={[0, 0.445, 0.39]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.055, 0.86, 10]} />
        <meshStandardMaterial map={fabricTex} color="#DDE9F6" roughness={0.62} />
      </mesh>
      {/* Ergonomic Contoured Lumbar Backrest */}
      <mesh position={[0, 0.83, -0.3]} rotation={[-0.13, 0, 0]} castShadow>
        <boxGeometry args={[0.84, 0.66, 0.1]} />
        <meshStandardMaterial map={fabricTex} color="#F3F8FE" roughness={0.58} metalness={0.04} />
      </mesh>
      {/* Brushed Aluminum Backrest Spine Brackets */}
      {[-0.24, 0.24].map((sx, i) => (
        <mesh key={i} position={[sx, 0.66, -0.35]} rotation={[-0.13, 0, 0]}>
          <boxGeometry args={[0.045, 0.44, 0.03]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.24} />
        </mesh>
      ))}
      {/* Subtle Emissive Clinical Status Edge Bar on Top of Backrest */}
      <mesh position={[0, 1.155, -0.345]}>
        <boxGeometry args={[0.76, 0.032, 0.04]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={0.42}
          roughness={0.28}
        />
      </mesh>
      {/* Brushed-Aluminum Curved Hospital Armrests */}
      {[-0.45, 0.45].map((ax, i) => (
        <group key={i} position={[ax, 0, 0]}>
          <mesh position={[0, 0.635, 0.02]}>
            <boxGeometry args={[0.06, 0.045, 0.62]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.78} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.51, 0.26]} rotation={[0.18, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.026, 0.24, 8]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0.51, -0.22]} rotation={[-0.14, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.026, 0.24, 8]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.75} roughness={0.24} />
          </mesh>
        </group>
      ))}
      {/* Subtle Floor Seat Status Indicator Strip */}
      <mesh position={[0, 0.022, 0.56]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.52, 0.055]} />
        <meshBasicMaterial color={hex} />
      </mesh>
      <group name={`seat-${seatId}`} />
    </group>
  );
});

/** Isolated seat renderer so status ticks never re-render the static hospital architecture */
const SeatRowMeshes = memo(function SeatRowMeshes({
  fabricTex,
}: {
  fabricTex?: THREE.CanvasTexture;
}) {
  const seats = useWardStore((s) => s.seats);
  return (
    <group>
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
            fabricTex={fabricTex}
          />
        );
      })}
    </group>
  );
});

/** Modern Curved Clinical Frontdesk Counter with Glass Sneeze Guard, Desk Lamp & Dual Monitors */
function FrontdeskTriageConsole({
  oakTex,
  marbleTex,
  ecgScreenTex,
  gridScreenTex,
  contactShadowTex,
}: {
  oakTex?: THREE.CanvasTexture;
  marbleTex?: THREE.CanvasTexture;
  ecgScreenTex?: THREE.CanvasTexture;
  gridScreenTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const { x, z, width, depth, height } = FRONTDESK_STATION;
  const radius = depth / 2;
  return (
    <group>
      {/* Grounded Contact Shadow beneath Frontdesk */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.008, z + 0.04]}>
        <planeGeometry args={[width + 1.15, depth + 0.95]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>

      {/* Recessed Dark Architectural Toe-Kick Base */}
      <mesh position={[x, 0.06, z]}>
        <boxGeometry args={[width - 0.08, 0.12, depth - 0.1]} />
        <meshStandardMaterial color="#334155" roughness={0.55} />
      </mesh>

      {/* Sculpted Curved Marble Counter Core + Rounded End-Caps */}
      <mesh position={[x, height / 2 + 0.05, z]} castShadow receiveShadow>
        <boxGeometry args={[width, height - 0.1, depth]} />
        <meshStandardMaterial map={marbleTex} color="#FFFFFF" metalness={0.08} roughness={0.28} />
      </mesh>
      {[-width / 2, width / 2].map((dx, i) => (
        <mesh key={`rcap-${i}`} position={[x + dx, height / 2 + 0.05, z]} castShadow receiveShadow>
          <cylinderGeometry args={[radius, radius, height - 0.1, 16]} />
          <meshStandardMaterial map={marbleTex} color="#FFFFFF" metalness={0.08} roughness={0.28} />
        </mesh>
      ))}

      {/* Warm Vertical Oak Slat Feature Apron */}
      <mesh position={[x, 0.54, z + depth / 2 + 0.02]}>
        <boxGeometry args={[width - 0.16, 0.66, 0.035]} />
        <meshStandardMaterial map={oakTex} color="#FFFFFF" roughness={0.62} />
      </mesh>
      {/* Recessed Clinical Cyan LED Under-Counter Strip */}
      <mesh position={[x, height - 0.04, z + depth / 2 + 0.03]}>
        <boxGeometry args={[width - 0.04, 0.035, 0.03]} />
        <meshStandardMaterial
          color="#0284C7"
          emissive="#0EA5E9"
          emissiveIntensity={0.65}
          roughness={0.25}
        />
      </mesh>

      {/* Cantilevered Rounded Quartz Transaction Countertop */}
      <mesh position={[x, height + 0.028, z]}>
        <boxGeometry args={[width + 0.12, 0.055, depth + 0.14]} />
        <meshStandardMaterial map={marbleTex} color="#FFFFFF" metalness={0.14} roughness={0.2} />
      </mesh>
      {[-width / 2 - 0.06, width / 2 + 0.06].map((dx, i) => (
        <mesh key={`tcap-${i}`} position={[x + dx, height + 0.028, z]}>
          <cylinderGeometry args={[radius + 0.07, radius + 0.07, 0.055, 16]} />
          <meshStandardMaterial map={marbleTex} color="#FFFFFF" metalness={0.14} roughness={0.2} />
        </mesh>
      ))}

      {/* Glass Sneeze Guard with Brushed Aluminum Stanchion Clamps */}
      <mesh position={[x, height + 0.34, z + depth / 2 - 0.01]}>
        <boxGeometry args={[width - 0.14, 0.56, 0.022]} />
        <meshStandardMaterial
          color="#E0F2FE"
          transparent
          opacity={0.32}
          roughness={0.1}
          metalness={0.18}
        />
      </mesh>
      {[-1.1, 0, 1.1].map((sx, i) => (
        <mesh key={`clamp-${i}`} position={[x + sx, height + 0.12, z + depth / 2 - 0.01]}>
          <boxGeometry args={[0.045, 0.14, 0.045]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.78} roughness={0.22} />
        </mesh>
      ))}

      {/* Modern Warm Architectural Desk Lamp on Left Edge of Counter */}
      <group position={[x - 1.25, height + 0.06, z - 0.04]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.075, 0.085, 0.03, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.19, -0.02]} rotation={[0.14, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.014, 0.34, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0.03, 0.35, 0.04]} rotation={[0.25, 0, -0.25]}>
          <coneGeometry args={[0.085, 0.09, 12]} />
          <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0.03, 0.31, 0.04]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshStandardMaterial color="#FEF3C7" emissive="#FDE68A" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Dual Glowing Clinical Telemetry Monitors */}
      {[-0.6, 0.56].map((dx, i) => (
        <group
          key={i}
          position={[x + dx, height + 0.24, z - 0.08]}
          rotation={[0.2, i === 0 ? 0.16 : -0.16, 0]}
        >
          <mesh position={[0, -0.17, -0.02]}>
            <boxGeometry args={[0.12, 0.12, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.68, 0.4, 0.03]} />
            <meshStandardMaterial color="#1E293B" metalness={0.45} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, -0.025]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial map={i === 0 ? ecgScreenTex : gridScreenTex} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <planeGeometry args={[0.62, 0.34]} />
            <meshBasicMaterial map={i === 0 ? ecgScreenTex : gridScreenTex} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function EmergencyDoctorEntrance({
  signTex,
  metalTex,
  contactShadowTex,
}: {
  signTex?: THREE.CanvasTexture;
  metalTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const { x, z, width, height } = DOCTOR_DOOR;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width + 0.32, height + 0.18, 0.26]} />
        <meshStandardMaterial map={metalTex} color="#94A3B8" metalness={0.55} roughness={0.28} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width * 0.245, height / 2 - 0.04, 0.06]}>
          <mesh>
            <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
            <meshStandardMaterial map={metalTex} color="#FFF1F2" roughness={0.28} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.35, 0.05]}>
            <planeGeometry args={[0.52, 0.95]} />
            <meshStandardMaterial
              color="#BAE6FD"
              roughness={0.1}
              metalness={0.22}
              transparent
              opacity={0.78}
            />
          </mesh>
          <mesh position={[0, -0.92, 0.05]}>
            <planeGeometry args={[width * 0.44, 0.45]} />
            <meshStandardMaterial map={metalTex} color="#CBD5E1" metalness={0.65} roughness={0.26} />
          </mesh>
        </group>
      ))}
      {/* Emergency Transom Sign — Plane sits cleanly 0.05m proud of box */}
      <mesh position={[0, height + 0.38, 0.14]}>
        <boxGeometry args={[width + 0.5, 0.48, 0.14]} />
        <meshStandardMaterial color="#BE123C" roughness={0.3} />
      </mesh>
      <mesh position={[0, height + 0.38, 0.26]}>
        <planeGeometry args={[width + 0.42, 0.42]} />
        <meshBasicMaterial map={signTex} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`rs-${side}`} position={[side * (width / 2 + 0.16), height / 2, 0.15]}>
          <boxGeometry args={[0.05, height, 0.04]} />
          <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.35} roughness={0.3} />
        </mesh>
      ))}

      {/* Adjacent Mobile Red Medical Crash Cart with Grounded Shadow */}
      <group position={[1.95, 0, 0.55]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
          <planeGeometry args={[1.05, 0.85]} />
          <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.8} />
        </mesh>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.68, 0.78, 0.48]} />
          <meshStandardMaterial color="#E11D48" roughness={0.32} metalness={0.18} />
        </mesh>
        {[0.24, 0.46, 0.68].map((dy, i) => (
          <mesh key={i} position={[0, dy, 0.255]}>
            <boxGeometry args={[0.56, 0.16, 0.02]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 0.98, 0]}>
          <boxGeometry args={[0.42, 0.26, 0.26]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.99, 0.15]}>
          <planeGeometry args={[0.32, 0.18]} />
          <meshBasicMaterial color="#0EA5E9" />
        </mesh>
      </group>
    </group>
  );
}

function IndoorPlanter({
  position,
  foliageTex,
  contactShadowTex,
}: {
  position: [number, number, number];
  foliageTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.78} />
      </mesh>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.22, 0.56, 12]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 10]} />
        <meshStandardMaterial color="#4A3728" roughness={0.95} />
      </mesh>
      {/* Multi-Cluster Soft Architectural Indoor Foliage */}
      <mesh position={[0, 0.78, 0]}>
        <sphereGeometry args={[0.28, 10, 8]} />
        <meshStandardMaterial map={foliageTex} color="#3E825A" roughness={0.82} />
      </mesh>
      <mesh position={[-0.14, 0.68, 0.12]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial map={foliageTex} color="#4F966B" roughness={0.82} />
      </mesh>
      <mesh position={[0.15, 0.72, -0.09]}>
        <sphereGeometry args={[0.21, 10, 8]} />
        <meshStandardMaterial map={foliageTex} color="#35734E" roughness={0.82} />
      </mesh>
    </group>
  );
}

function ClinicalFloorPathways({
  carpetTex,
  zoneADecal,
  zoneBDecal,
  erDecal,
}: {
  carpetTex?: THREE.CanvasTexture;
  zoneADecal?: THREE.CanvasTexture;
  zoneBDecal?: THREE.CanvasTexture;
  erDecal?: THREE.CanvasTexture;
}) {
  return (
    <group position={[0, 0.018, 0]}>
      {/* Subtle Zone A & Zone B woven acoustic floor rugs centered cleanly under each 2x2 seat wing */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3.0, -0.008, 0.05]} receiveShadow>
        <planeGeometry args={[4.4, 5.1]} />
        <meshStandardMaterial map={carpetTex} color="#E2F0FC" roughness={0.88} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.0, -0.008, 0.05]} receiveShadow>
        <planeGeometry args={[4.4, 5.1]} />
        <meshStandardMaterial map={carpetTex} color="#ECE6FC" roughness={0.88} />
      </mesh>

      {/* Directional Clinical Floor Striping Signage (CARDIOLOGY PRIORITY / GENERAL OBSERVATION / ER BAY) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.98, 0.004, 2.96]}>
        <planeGeometry args={[2.55, 0.42]} />
        <meshBasicMaterial map={zoneADecal} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.98, 0.004, 2.96]}>
        <planeGeometry args={[2.55, 0.42]} />
        <meshBasicMaterial map={zoneBDecal} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.65, 0.004, -3.65]}>
        <planeGeometry args={[1.65, 0.34]} />
        <meshBasicMaterial map={erDecal} />
      </mesh>

      {/* Main Center Aisle Guidance Strip (x = 0, stops cleanly at cross-corridor z = -3.15) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.55]}>
        <planeGeometry args={[0.14, 7.4]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.55]}>
        <planeGeometry args={[0.34, 7.6]} />
        <meshBasicMaterial color="#BAE6FD" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Center Corridor Junction Node at [0, -3.15] — 1.65m clear of seat row at z = -1.5 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.007, -3.15]}>
        <circleGeometry args={[0.22, 16]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>

      {/* Red ER Transfer Guidance Strip from Center Junction -> Doctor Door */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.55, 0.006, -3.15]}>
        <planeGeometry args={[3.24, 0.14]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, 0.006, -4.1]}>
        <planeGeometry args={[0.14, 2.04]} />
        <meshBasicMaterial color="#E11D48" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, 0, -4.68]}>
        <planeGeometry args={[2.5, 0.85]} />
        <meshBasicMaterial color="#FECDD3" transparent opacity={0.6} depthWrite={false} />
      </mesh>

      {/* Violet Frontdesk Nurse Dispatch Strip from Frontdesk -> Center Junction */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.5, 0.006, -3.15]}>
        <planeGeometry args={[3.0, 0.12]} />
        <meshBasicMaterial color="#7C3AED" />
      </mesh>
    </group>
  );
}

/** Parked Spoked Medical Wheelchair beside Waiting Room Right Aisle */
function ParkedWheelchair({
  position,
  rotationY = -0.35,
  contactShadowTex,
}: {
  position: [number, number, number];
  rotationY?: number;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <planeGeometry args={[0.92, 0.98]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.78} />
      </mesh>
      {/* Seat Sling & Backrest */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.48, 0.06, 0.46]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.78, -0.22]} castShadow>
        <boxGeometry args={[0.46, 0.48, 0.05]} />
        <meshStandardMaterial color="#1E293B" roughness={0.7} />
      </mesh>
      {/* Push Handles & Chrome Frame Armrests */}
      {[-0.25, 0.25].map((sx, i) => (
        <group key={i} position={[sx, 0, 0]}>
          <mesh position={[0, 0.72, -0.22]}>
            <cylinderGeometry args={[0.015, 0.015, 0.62, 8]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.22} />
          </mesh>
          <mesh position={[0, 1.02, -0.3]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.16, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.68, 0.02]}>
            <boxGeometry args={[0.045, 0.04, 0.44]} />
            <meshStandardMaterial color="#334155" roughness={0.55} />
          </mesh>
          {/* Large Rear Spoked Wheel Rim + Hub */}
          <mesh position={[sx > 0 ? 0.04 : -0.04, 0.34, -0.06]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.31, 0.024, 8, 20]} />
            <meshStandardMaterial color="#0F172A" roughness={0.8} />
          </mesh>
          <mesh position={[sx > 0 ? 0.04 : -0.04, 0.34, -0.06]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.25, 0.012, 6, 16]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* Small Front Caster */}
          <mesh position={[0, 0.1, 0.28]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.08, 0.018, 6, 12]} />
            <meshStandardMaterial color="#0F172A" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function WaitingRoomInterior({
  roofOpen,
  emphasizeCameras = false,
  alertActive = false,
}: {
  roofOpen: boolean;
  emphasizeCameras?: boolean;
  alertActive?: boolean;
}) {
  const textures = useMemo(
    () => ({
      floor: createClinicalTerrazzoTexture(9, 7),
      floorRough: createTerrazzoRoughnessTexture(9, 7),
      contactShadow: createContactShadowTexture(),
      zoneADecal: createFloorDecalTexture("ZONE A · CARDIOLOGY PRIORITY", "#0284C7", "#EFF6FF"),
      zoneBDecal: createFloorDecalTexture("ZONE B · GENERAL OBSERVATION", "#7C3AED", "#F5F3FF"),
      erDecal: createFloorDecalTexture("ER / DOCTOR BAY →", "#E11D48", "#FFF1F2"),
      plinthPaver: createConcretePaverTexture(6, 5),
      cladding: createFacadeCladdingTexture(5, 2),
      sandstone: createSandstoneTexture(3, 2),
      roofDeck: createRoofMembraneTexture(6, 4),
      oakWood: createOakWoodTexture(2, 1),
      canopyOak: createOakWoodTexture(6, 2),
      brushedMetal: createBrushedMetalTexture(2, 3),
      marble: createMarbleCounterTexture(),
      carpet: createZoneCarpetTexture(4, 5),
      seatFabric: createSeatFabricTexture(),
      solar: createSolarPanelTexture(),
      hvac: createHvacVentTexture(),
      roofGrass: createGrassTexture(2, 1),
      foliage: createFoliageTexture(),
      deskEcg: createFrontdeskScreenTexture("ecg"),
      deskGrid: createFrontdeskScreenTexture("grid"),
      glass: createUpperWingGlassTexture(),
      helipad: createHelipadTexture(),
      canopySign: createFacadeBannerTexture(
        "EMERGENCY & TRIAGE",
        "WATCHGUARD AI PATIENT-SAFETY ENTRANCE",
        "#0F172A",
        "#E11D48",
      ),
      towerSign: createFacadeBannerTexture(
        "WATCHGUARD HOSPITAL",
        "SMART MEDICAL CENTER · EDGE AI TRIAGE",
        "#0F172A",
        "#0284C7",
      ),
      erDoorSign: createFacadeBannerTexture(
        "EMERGENCY · DOCTOR BAY",
        "PRIORITY RAPID ESCALATION",
        "#9F1239",
        "#FB7185",
      ),
      queueBoard: createQueueBoardTexture(),
      receptionWall: createReceptionWallTexture(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t?.dispose());
    };
  }, [textures]);

  return (
    <group>
      {/* Elevated Architectural Hospital Foundation Plinth & Front Entry Apron */}
      <mesh position={[0, -0.14, -0.05]} receiveShadow>
        <boxGeometry args={[14.4, 0.26, 12.2]} />
        <meshStandardMaterial map={textures.plinthPaver} color="#F1F5F9" metalness={0.05} roughness={0.68} />
      </mesh>
      <mesh position={[0, -0.19, 6.28]} receiveShadow>
        <boxGeometry args={[6.4, 0.14, 0.55]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.65} />
      </mesh>
      <mesh position={[-4.8, -0.14, 6.25]} rotation={[0.16, 0, 0]} receiveShadow>
        <boxGeometry args={[2.2, 0.08, 1.3]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.65} />
      </mesh>
      {[-5.5, 5.5].map((px, i) => (
        <group key={`ep-${i}`} position={[px, -0.02, 5.75]}>
          <mesh receiveShadow>
            <boxGeometry args={[1.8, 0.42, 0.55]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <boxGeometry args={[1.6, 0.22, 0.42]} />
            <meshStandardMaterial color="#4D9A6A" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Main Bright Terrazzo/Epoxy Hospital Floor with PBR Roughness Map */}
      <mesh position={[0, 0, -0.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13.0, 10.8]} />
        <meshStandardMaterial
          map={textures.floor}
          roughnessMap={textures.floorRough}
          color="#FFFFFF"
          roughness={0.55}
          metalness={0.08}
        />
      </mesh>

      <mesh position={[0, 0.022, 5.15]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 0.65]} />
        <meshStandardMaterial color="#475569" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.018, 5.22]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.0, 0.07]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>

      {/* Rear Architectural Corner Structural Columns (Front columns lift with cutaway shell) */}
      {[
        [-6.46, -5.42],
        [6.46, -5.42],
      ].map(([cx, cz], i) => (
        <mesh key={`col-${i}`} position={[cx, 1.9, cz]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 3.82, 0.36]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} metalness={0.08} />
        </mesh>
      ))}

      {/* Back Architectural Wall + Clean Dark-Slate Cutaway Section Cap + Oak Reception Feature Wall */}
      <mesh position={[0, 1.88, -5.42]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 3.76, 0.24]} />
        <meshStandardMaterial map={textures.cladding} color="#FFFFFF" metalness={0.04} roughness={0.5} />
      </mesh>
      <mesh position={[0, 3.79, -5.42]}>
        <boxGeometry args={[13.28, 0.06, 0.28]} />
        <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.18} />
      </mesh>
      <mesh position={[-3.3, 1.9, -5.26]}>
        <boxGeometry args={[3.9, 3.1, 0.04]} />
        <meshStandardMaterial map={textures.oakWood} color="#FFFFFF" roughness={0.68} />
      </mesh>
      <mesh position={[-3.3, 2.35, -5.21]}>
        <planeGeometry args={[3.72, 1.86]} />
        <meshBasicMaterial map={textures.receptionWall} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh position={[0, 0.08, -5.27]}>
        <boxGeometry args={[12.8, 0.16, 0.04]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[-3.3, 3.48, -5.24]}>
        <boxGeometry args={[4.2, 0.06, 0.05]} />
        <meshStandardMaterial color="#0284C7" roughness={0.35} />
      </mesh>

      {/* Wall-Mounted Digital Waiting Queue Display Screen — Clean 0.03m proud offset */}
      <group position={[0.1, 2.25, -5.24]}>
        <mesh>
          <boxGeometry args={[2.15, 1.15, 0.08]} />
          <meshStandardMaterial color="#0F172A" metalness={0.4} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.07]}>
          <planeGeometry args={[2.02, 1.02]} />
          <meshBasicMaterial map={textures.queueBoard} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      </group>

      {/* Left & Right Low Architectural Knee-Walls with Dark Cutaway Cross-Section Caps */}
      {[-6.46, 6.46].map((wx, sIdx) => (
        <group key={`sidewall-base-${sIdx}`} position={[wx, 0, -0.15]}>
          <mesh position={[0, 0.45, 0]} receiveShadow>
            <boxGeometry args={[0.2, 0.9, 10.6]} />
            <meshStandardMaterial map={textures.cladding} color="#F8FAFC" roughness={0.52} />
          </mesh>
          <mesh position={[0, 0.925, 0]}>
            <boxGeometry args={[0.25, 0.055, 10.66]} />
            <meshStandardMaterial color="#334155" metalness={0.25} roughness={0.42} />
          </mesh>
        </group>
      ))}

      <ClinicalFloorPathways
        carpetTex={textures.carpet}
        zoneADecal={textures.zoneADecal}
        zoneBDecal={textures.zoneBDecal}
        erDecal={textures.erDecal}
      />
      <FrontdeskTriageConsole
        oakTex={textures.oakWood}
        marbleTex={textures.marble}
        ecgScreenTex={textures.deskEcg}
        gridScreenTex={textures.deskGrid}
        contactShadowTex={textures.contactShadow}
      />
      <EmergencyDoctorEntrance
        signTex={textures.erDoorSign}
        metalTex={textures.brushedMetal}
        contactShadowTex={textures.contactShadow}
      />

      <IndoorPlanter position={[-5.7, 0, -4.6]} foliageTex={textures.foliage} contactShadowTex={textures.contactShadow} />
      <IndoorPlanter position={[-5.7, 0, 4.3]} foliageTex={textures.foliage} contactShadowTex={textures.contactShadow} />
      <IndoorPlanter position={[5.7, 0, 4.3]} foliageTex={textures.foliage} contactShadowTex={textures.contactShadow} />
      <HandSanitizerStand position={[-5.55, 0, 1.55]} contactShadowTex={textures.contactShadow} />
      <ParkedWheelchair position={[5.48, 0, 1.65]} contactShadowTex={textures.contactShadow} />

      {/* Upgraded Sculpted Smart AI Dome/PTZ Cameras + Center Pendant Ceiling AI Dome */}
      <SmartCctvCamera
        position={[-5.55, 3.15, -5.3]}
        rotationY={Math.PI * 0.16}
        emphasized={emphasizeCameras}
        alertRed={alertActive}
      />
      <SmartCctvCamera
        position={[5.35, 3.15, -5.3]}
        rotationY={-Math.PI * 0.16}
        emphasized={emphasizeCameras}
        alertRed={alertActive}
      />
      <PendantCeilingAiDome emphasized={emphasizeCameras} alertRed={alertActive} />

      {/* Tandem Structural Steel Bench Frames + Ergonomic Cushioned Seats */}
      <TandemBenchFrames contactShadowTex={textures.contactShadow} />
      <SeatRowMeshes fabricTex={textures.seatFabric} />

      <CutawayHospitalUpperShell
        open={roofOpen}
        glassTex={textures.glass}
        helipadTex={textures.helipad}
        canopySignTex={textures.canopySign}
        towerSignTex={textures.towerSign}
        claddingTex={textures.cladding}
        sandstoneTex={textures.sandstone}
        roofTex={textures.roofDeck}
        oakTex={textures.canopyOak}
        metalTex={textures.brushedMetal}
        solarTex={textures.solar}
        hvacTex={textures.hvac}
        roofGrassTex={textures.roofGrass}
        foliageTex={textures.foliage}
      />
    </group>
  );
}

export default memo(WaitingRoomInterior);
