"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";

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

function createClinicalFloorTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#F6F9FC";
  ctx.fillRect(0, 0, size, size);

  // Subtle terrazzo tile variation
  ctx.fillStyle = "rgba(148, 163, 184, 0.06)";
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Fine tile grout lines
  ctx.strokeStyle = "#DCE5F0";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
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

function createUpperWingGlassTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // Sky-reflective architectural curtain wall gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#7DD3FC");
  grad.addColorStop(0.45, "#38BDF8");
  grad.addColorStop(1, "#0284C7");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal daylight glass reflections
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  for (let i = -1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 110, h);
    ctx.lineTo(i * 110 + 48, h);
    ctx.lineTo(i * 110 + 135, 0);
    ctx.lineTo(i * 110 + 88, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp brushed-aluminum mullions
  ctx.fillStyle = "#F1F5F9";
  for (let x = 0; x <= w; x += 64) {
    ctx.fillRect(x - 3, 0, 6, h);
  }
  ctx.fillRect(0, h * 0.68, w, 6);
  ctx.fillRect(0, 0, w, 8);
  ctx.fillRect(0, h - 8, w, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelipadTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const s = 512;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#475569";
  ctx.fillRect(0, 0, s, s);

  // Subtle textured concrete deck
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, s - 16, s - 16);

  // Outer amber safety circle
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 200, 0, Math.PI * 2);
  ctx.stroke();

  // Inner white ring
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 168, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp aviation H
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(174, 146, 38, 220);
  ctx.fillRect(300, 146, 38, 220);
  ctx.fillRect(174, 236, 164, 38);

  const tex = new THREE.CanvasTexture(canvas);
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

  // Left medical cross emblem badge
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(26, 36, 120, 120);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(72, 56, 28, 80);
  ctx.fillRect(46, 82, 80, 28);

  // Accent bottom bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 14, w, 14);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 62px system-ui, -apple-system, sans-serif";
  ctx.fillText(title, 178, 102);

  ctx.fillStyle = "#BAE6FD";
  ctx.font = "700 30px ui-monospace, monospace";
  ctx.fillText(subtitle, 180, 148);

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
  ctx.fillText("AEGISMED · WAITING ROOM TRIAGE MONITOR", 18, 30);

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
/* Smoothly lifts & fades away when `roofOpen = true` to inspect interior     */
/* -------------------------------------------------------------------------- */

function CutawayHospitalUpperShell({
  open,
  glassTex,
  helipadTex,
  canopySignTex,
  towerSignTex,
}: {
  open: boolean;
  glassTex?: THREE.CanvasTexture;
  helipadTex?: THREE.CanvasTexture;
  canopySignTex?: THREE.CanvasTexture;
  towerSignTex?: THREE.CanvasTexture;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const opacityRef = useRef(open ? 0 : 1);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const targetY = open ? 9.5 : 0;
    const targetOpacity = open ? 0 : 1;
    if (groupRef.current) {
      groupRef.current.position.y = THREE.MathUtils.damp(
        groupRef.current.position.y,
        targetY,
        4.6,
        dt,
      );
      opacityRef.current = THREE.MathUtils.damp(opacityRef.current, targetOpacity, 5.4, dt);
      groupRef.current.visible = opacityRef.current > 0.03;

      groupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          const apply = (m: THREE.Material) => {
            const baseOpacity = (m.userData.baseOpacity as number | undefined) ?? 1;
            const nextOpacity = baseOpacity * opacityRef.current;
            m.opacity = nextOpacity;
            m.transparent = nextOpacity < 0.99 || baseOpacity < 1;
          };
          if (Array.isArray(mat)) mat.forEach(apply);
          else if (mat) apply(mat);
        }
      });
    }
  });

  return (
    <group ref={groupRef}>
      {/* ---------- Ground-Floor Front Glazed Lobby Wall & Sliding Doors (z = +5.28) ---------- */}
      {/* Left & Right Curtain-Wall Glass Panels */}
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
      {/* Center Automatic Glass Entrance Sliding Doors */}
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
      {/* Transom Glass above Entrance Doors */}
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
      {/* Aluminum Vertical Door & Window Mullions across Front Facade */}
      {[-6.35, -4.2, -2.0, 0, 2.0, 4.2, 6.35].map((mx, i) => (
        <mesh key={`fm-${i}`} position={[mx, 1.9, 5.32]} castShadow>
          <boxGeometry args={[0.14, 3.75, 0.16]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.35} roughness={0.32} />
        </mesh>
      ))}
      {/* Horizontal Aluminum Transom Beam */}
      <mesh position={[0, 2.72, 5.33]}>
        <boxGeometry args={[12.9, 0.14, 0.16]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.35} roughness={0.32} />
      </mesh>

      {/* ---------- Ground-Floor Roof Slab & Architectural Parapet (y = 3.85) ---------- */}
      <mesh position={[0, 3.85, -0.05]} castShadow receiveShadow>
        <boxGeometry args={[13.6, 0.34, 11.4]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.42} metalness={0.1} />
      </mesh>
      {/* Crisp Medical Blue Perimeter Fascia Band */}
      <mesh position={[0, 3.74, 5.66]}>
        <boxGeometry args={[13.64, 0.12, 0.06]} />
        <meshStandardMaterial color="#0284C7" roughness={0.3} />
      </mesh>
      {/* Front & Side Low Roof Safety Parapet Walls */}
      <mesh position={[0, 4.22, 5.56]}>
        <boxGeometry args={[13.5, 0.42, 0.18]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.45} />
      </mesh>
      <mesh position={[-6.7, 4.22, 2.8]}>
        <boxGeometry args={[0.18, 0.42, 5.6]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.45} />
      </mesh>
      <mesh position={[6.7, 4.22, 2.8]}>
        <boxGeometry args={[0.18, 0.42, 5.6]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.45} />
      </mesh>

      {/* ---------- Cantilevered Ambulance / Drop-Off Porte-Cochere Canopy ---------- */}
      <group position={[0, 0, 0]}>
        {/* Main Canopy Roof Deck */}
        <mesh position={[0.4, 3.68, 7.15]} castShadow receiveShadow>
          <boxGeometry args={[10.4, 0.34, 3.6]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} metalness={0.12} />
        </mesh>
        {/* Warm Oak Acoustic Under-Canopy Soffit */}
        <mesh position={[0.4, 3.49, 7.15]}>
          <boxGeometry args={[10.0, 0.05, 3.3]} />
          <meshStandardMaterial color="#D6A979" roughness={0.65} />
        </mesh>
        {/* Crisp Illuminated Canopy Fascia Sign ("AEGISMED EMERGENCY") */}
        <mesh position={[0.4, 3.72, 8.98]}>
          <planeGeometry args={[7.4, 1.05]} />
          <meshBasicMaterial map={canopySignTex} />
        </mesh>
        <mesh position={[0.4, 3.72, 8.94]}>
          <boxGeometry args={[7.6, 1.15, 0.08]} />
          <meshStandardMaterial color="#0F172A" roughness={0.4} />
        </mesh>
        {/* Architectural Steel Support Columns under Canopy */}
        {[-4.2, 5.0].map((cx, i) => (
          <group key={`ccol-${i}`} position={[cx, 0, 8.55]}>
            <mesh position={[0, 1.75, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.2, 3.55, 12]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.45} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.26, 0.28, 0.5, 12]} />
              <meshStandardMaterial color="#64748B" roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ---------- Stepped 2nd-Floor Clinical Hospital Wing (z = -5.5 to +1.0) ---------- */}
      <group position={[0, 4.02, -2.25]}>
        {/* Main White Concrete Core Structure */}
        <mesh position={[0, 1.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[12.8, 3.5, 6.2]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.45} metalness={0.05} />
        </mesh>
        {/* Panoramic Ribbon Curtain-Wall Windows wrapping Front, Left & Right */}
        <mesh position={[0, 1.75, 3.12]}>
          <planeGeometry args={[12.2, 2.25]} />
          <meshStandardMaterial map={glassTex} roughness={0.2} metalness={0.28} />
        </mesh>
        <mesh position={[-6.42, 1.75, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[5.6, 2.25]} />
          <meshStandardMaterial map={glassTex} roughness={0.2} metalness={0.28} />
        </mesh>
        <mesh position={[6.42, 1.75, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[5.6, 2.25]} />
          <meshStandardMaterial map={glassTex} roughness={0.2} metalness={0.28} />
        </mesh>
        {/* Warm Oak Architectural Sun-Shading Louvers (Brise-Soleil) on Left Wing */}
        {[-5.6, -5.0, -4.4, -3.8, -3.2, -2.6].map((lx, i) => (
          <mesh key={`louver-${i}`} position={[lx, 1.75, 3.24]} castShadow>
            <boxGeometry args={[0.1, 2.6, 0.24]} />
            <meshStandardMaterial color="#C89B6E" roughness={0.62} />
          </mesh>
        ))}
        {/* Upper Overhanging Roof Cornice Slab */}
        <mesh position={[0, 3.64, 0.15]} castShadow receiveShadow>
          <boxGeometry args={[13.4, 0.32, 6.8]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} metalness={0.08} />
        </mesh>
        {/* Upper Crown Signboard ("AEGISMED MEDICAL CENTER") */}
        <mesh position={[0, 4.3, 3.38]}>
          <boxGeometry args={[7.8, 1.12, 0.18]} />
          <meshStandardMaterial color="#0F172A" roughness={0.35} />
        </mesh>
        <mesh position={[0, 4.3, 3.48]}>
          <planeGeometry args={[7.5, 1.0]} />
          <meshBasicMaterial map={towerSignTex} />
        </mesh>
        {/* Iconic 3D Red Medical Cross Beacon on Upper Right Facade */}
        <group position={[4.9, 2.15, 3.22]}>
          <mesh>
            <boxGeometry args={[1.35, 1.35, 0.12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <boxGeometry args={[0.92, 0.28, 0.08]} />
            <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <boxGeometry args={[0.28, 0.92, 0.08]} />
            <meshStandardMaterial color="#E11D48" emissive="#E11D48" emissiveIntensity={0.4} />
          </mesh>
        </group>
        {/* Rooftop HVAC Mechanical Penthouse & Angled Solar Panels */}
        <mesh position={[-3.2, 4.25, -0.8]} castShadow>
          <boxGeometry args={[3.4, 0.95, 2.4]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.55} />
        </mesh>
        {[1.0, 2.6, 4.2].map((sx, i) => (
          <mesh key={`sol-${i}`} position={[sx, 4.02, -0.6]} rotation={[0.32, 0, 0]} castShadow>
            <boxGeometry args={[1.3, 0.06, 2.0]} />
            <meshStandardMaterial color="#1E3A5F" metalness={0.55} roughness={0.22} />
          </mesh>
        ))}
      </group>

      {/* ---------- Front Roof Terrace: Circular Hospital Helipad ("H") & Roof Garden ---------- */}
      <group position={[3.0, 4.04, 3.2]}>
        {/* Raised Circular Helipad Deck */}
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[2.05, 2.15, 0.14, 32]} />
          <meshStandardMaterial color="#64748B" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.95, 32]} />
          <meshStandardMaterial map={helipadTex} roughness={0.65} />
        </mesh>
        {/* 4 Amber Aviation Perimeter Beacons */}
        {[
          [1.92, 0.12, 0],
          [-1.92, 0.12, 0],
          [0, 0.12, 1.92],
          [0, 0.12, -1.92],
        ].map(([bx, by, bz], i) => (
          <mesh key={`hlight-${i}`} position={[bx, by, bz]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshStandardMaterial color="#FACC15" emissive="#F59E0B" emissiveIntensity={0.9} />
          </mesh>
        ))}
      </group>

      {/* Front-Left Rooftop Green Garden Planter Bed */}
      <group position={[-3.5, 4.06, 3.3]}>
        <mesh receiveShadow>
          <boxGeometry args={[4.4, 0.24, 2.2]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[4.1, 0.08, 1.9]} />
          <meshStandardMaterial color="#6BB884" roughness={0.85} />
        </mesh>
        {[-1.3, 0, 1.3].map((gx, i) => (
          <mesh key={`bush-${i}`} position={[gx, 0.36, 0]} castShadow>
            <dodecahedronGeometry args={[0.42, 1]} />
            <meshStandardMaterial color="#4D9A6A" roughness={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Interior Clinical Equipment & Furniture                                    */
/* -------------------------------------------------------------------------- */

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
      coneMatRef.current.opacity = 0.055 + Math.sin(state.clock.elapsedTime * 2.0) * 0.015;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh>
        <boxGeometry args={[0.14, 0.14, 0.18]} />
        <meshStandardMaterial color="#64748B" metalness={0.45} roughness={0.35} />
      </mesh>
      <group position={[0, -0.04, 0.18]} rotation={[0.45, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.2, 0.14, 0.34]} />
          <meshStandardMaterial color="#FFFFFF" metalness={0.2} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.18]}>
          <cylinderGeometry args={[0.055, 0.055, 0.03, 14]} />
          <meshStandardMaterial color="#0284C7" roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 2.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1.65, 4.3, 24, 1, true]} />
          <meshBasicMaterial
            ref={coneMatRef}
            color="#0284C7"
            transparent
            opacity={0.055}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Upgraded Ergonomic Hospital Waiting Seat with Brushed Steel Frame & Status Trim */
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
      {/* Low profile brushed-aluminum base frame */}
      <mesh position={[0, 0.035, 0]} receiveShadow>
        <boxGeometry args={[0.92, 0.07, 0.84]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.4} roughness={0.32} />
      </mesh>
      {/* Status Indicator Base Trim */}
      <mesh position={[0, 0.078, 0]}>
        <boxGeometry args={[0.95, 0.024, 0.87]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={0.35}
          roughness={0.3}
        />
      </mesh>
      {/* Dual Chrome Support Legs */}
      {[-0.28, 0.28].map((lx, i) => (
        <mesh key={i} position={[lx, 0.23, 0]}>
          <cylinderGeometry args={[0.038, 0.042, 0.34, 8]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.65} roughness={0.25} />
        </mesh>
      ))}
      {/* Horizontal Under-Seat Beam */}
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[0.72, 0.05, 0.14]} />
        <meshStandardMaterial color="#64748B" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Contoured Upholstered Seat Cushion */}
      <mesh position={[0, 0.44, 0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.12, 0.72]} />
        <meshStandardMaterial color="#DCEBFA" roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Ergonomic Angled Backrest + Lumbar Pad */}
      <mesh position={[0, 0.82, -0.3]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.84, 0.68, 0.11]} />
        <meshStandardMaterial color="#EFF6FF" roughness={0.5} metalness={0.05} />
      </mesh>
      {/* Backrest Status Rim Accent */}
      <mesh position={[0, 1.15, -0.34]}>
        <boxGeometry args={[0.78, 0.036, 0.045]} />
        <meshStandardMaterial
          color={hex}
          emissive={hex}
          emissiveIntensity={0.35}
          roughness={0.3}
        />
      </mesh>
      {/* Brushed Aluminum Armrests */}
      {[-0.44, 0.44].map((ax, i) => (
        <group key={i} position={[ax, 0, 0]}>
          <mesh position={[0, 0.63, 0.02]}>
            <boxGeometry args={[0.07, 0.055, 0.64]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.55} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.51, 0.25]}>
            <boxGeometry args={[0.05, 0.24, 0.05]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.55} roughness={0.28} />
          </mesh>
        </group>
      ))}
      {/* Seat Bay Floor Marker Bar */}
      <mesh position={[0, 0.015, 0.56]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.52, 0.06]} />
        <meshBasicMaterial color={hex} />
      </mesh>
      <group name={`seat-${seatId}`} />
    </group>
  );
}

/** Modern Warm-Oak & Quartz Frontdesk / Nurse Triage Console */
function FrontdeskTriageConsole() {
  const { x, z, width, depth, height } = FRONTDESK_STATION;
  return (
    <group>
      {/* Recessed Dark Slate Toe-Kick */}
      <mesh position={[x, 0.06, z]}>
        <boxGeometry args={[width - 0.14, 0.12, depth - 0.1]} />
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </mesh>
      {/* Main White Architectural Reception Counter */}
      <mesh position={[x, height / 2 + 0.05, z]} castShadow receiveShadow>
        <boxGeometry args={[width, height - 0.1, depth]} />
        <meshStandardMaterial color="#FFFFFF" metalness={0.06} roughness={0.32} />
      </mesh>
      {/* Warm Oak Fluted Front Panel Accent */}
      <mesh position={[x, 0.54, z + depth / 2 + 0.012]}>
        <boxGeometry args={[width - 0.26, 0.68, 0.03]} />
        <meshStandardMaterial color="#D6A979" roughness={0.65} />
      </mesh>
      {/* Crisp Medical Blue Top Accent Strip */}
      <mesh position={[x, height - 0.05, z + depth / 2 + 0.018]}>
        <boxGeometry args={[width - 0.1, 0.045, 0.03]} />
        <meshStandardMaterial color="#0284C7" roughness={0.28} />
      </mesh>
      {/* White Quartz Countertop Ledge */}
      <mesh position={[x, height + 0.025, z]} castShadow>
        <boxGeometry args={[width + 0.14, 0.05, depth + 0.12]} />
        <meshStandardMaterial color="#F8FAFC" metalness={0.12} roughness={0.22} />
      </mesh>
      {/* Clear Glass Reception Hygiene Partition */}
      <mesh position={[x, height + 0.34, z + depth / 2 - 0.02]}>
        <boxGeometry args={[width - 0.2, 0.56, 0.025]} />
        <meshStandardMaterial color="#E0F2FE" transparent opacity={0.32} roughness={0.12} />
      </mesh>
      {/* Dual Clinical Telemetry Screens */}
      {[-0.65, 0.55].map((dx, i) => (
        <group
          key={i}
          position={[x + dx, height + 0.24, z - 0.08]}
          rotation={[0.2, i === 0 ? 0.16 : -0.16, 0]}
        >
          <mesh>
            <boxGeometry args={[0.68, 0.4, 0.03]} />
            <meshStandardMaterial color="#1E293B" metalness={0.4} roughness={0.3} />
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

/** Emergency / Doctor Room Entrance + Adjacent Medical Crash Cart */
function EmergencyDoctorEntrance({ signTex }: { signTex?: THREE.CanvasTexture }) {
  const { x, z, width, height } = DOCTOR_DOOR;
  return (
    <group position={[x, 0, z]}>
      {/* Brushed Aluminum Door Frame */}
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width + 0.32, height + 0.18, 0.26]} />
        <meshStandardMaterial color="#94A3B8" metalness={0.45} roughness={0.3} />
      </mesh>
      {/* Double Automatic Frosted Hospital Doors */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width * 0.245, height / 2 - 0.04, 0.06]}>
          <mesh>
            <boxGeometry args={[width * 0.46, height - 0.14, 0.06]} />
            <meshStandardMaterial color="#FFF1F2" roughness={0.25} metalness={0.08} />
          </mesh>
          {/* Observation Glass Window Pane */}
          <mesh position={[0, 0.35, 0.035]}>
            <planeGeometry args={[0.52, 0.95]} />
            <meshStandardMaterial color="#BAE6FD" roughness={0.15} metalness={0.2} />
          </mesh>
          {/* Stainless Steel Kickplate */}
          <mesh position={[0, -0.92, 0.035]}>
            <planeGeometry args={[width * 0.44, 0.45]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.55} roughness={0.3} />
          </mesh>
        </group>
      ))}
      {/* Crisp Illuminated Emergency Transom Sign Bar */}
      <mesh position={[0, height + 0.38, 0.14]}>
        <boxGeometry args={[width + 0.5, 0.48, 0.14]} />
        <meshStandardMaterial color="#BE123C" roughness={0.3} />
      </mesh>
      <mesh position={[0, height + 0.38, 0.22]}>
        <planeGeometry args={[width + 0.42, 0.42]} />
        <meshBasicMaterial map={signTex} />
      </mesh>
      {/* Side Frame Red Accent Strips */}
      {[-1, 1].map((side) => (
        <mesh key={`rs-${side}`} position={[side * (width / 2 + 0.16), height / 2, 0.14]}>
          <boxGeometry args={[0.05, height, 0.04]} />
          <meshStandardMaterial color="#E11D48" roughness={0.35} />
        </mesh>
      ))}

      {/* Adjacent Mobile Red Medical Crash Cart (Props realism beside ER door) */}
      <group position={[1.95, 0, 0.55]}>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.68, 0.78, 0.48]} />
          <meshStandardMaterial color="#E11D48" roughness={0.35} metalness={0.15} />
        </mesh>
        {/* White drawer fronts */}
        {[0.24, 0.46, 0.68].map((dy, i) => (
          <mesh key={i} position={[0, dy, 0.245]}>
            <boxGeometry args={[0.56, 0.16, 0.02]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
          </mesh>
        ))}
        {/* Defibrillator / Vital Monitor on top of Cart */}
        <mesh position={[0, 0.98, 0]} castShadow>
          <boxGeometry args={[0.42, 0.26, 0.26]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.99, 0.135]}>
          <planeGeometry args={[0.32, 0.18]} />
          <meshBasicMaterial color="#0EA5E9" />
        </mesh>
      </group>
    </group>
  );
}

/** Potted Indoor Biophilic Plant for Warm Waiting Room Atmosphere */
function IndoorPlanter({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.22, 0.56, 12]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <dodecahedronGeometry args={[0.36, 1]} />
        <meshStandardMaterial color="#3F8E5E" roughness={0.8} />
      </mesh>
      <mesh position={[0.14, 0.88, 0.08]} castShadow>
        <dodecahedronGeometry args={[0.25, 1]} />
        <meshStandardMaterial color="#57A976" roughness={0.8} />
      </mesh>
    </group>
  );
}

/** Clean Clinical Floor Guidance Strips leading from Waiting Bays to Doctor Door */
function ClinicalFloorPathways() {
  return (
    <group position={[0, 0.012, 0]}>
      {/* Soft Zone Carpets / Floor Inlays under Zone A & Zone B */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3.0, -0.004, 0.02]} receiveShadow>
        <planeGeometry args={[4.4, 5.2]} />
        <meshStandardMaterial color="#E6F2FC" roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.0, -0.004, 0.02]} receiveShadow>
        <planeGeometry args={[4.4, 5.2]} />
        <meshStandardMaterial color="#EFEAFD" roughness={0.85} />
      </mesh>

      {/* Main Central Emergency Spine */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.2]}>
        <planeGeometry args={[0.14, 7.6]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>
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

  const textures = useMemo(
    () => ({
      floor: createClinicalFloorTexture(),
      glass: createUpperWingGlassTexture(),
      helipad: createHelipadTexture(),
      canopySign: createFacadeBannerTexture(
        "EMERGENCY & TRIAGE",
        "AEGISMED AI PATIENT-SAFETY ENTRANCE",
        "#0F172A",
        "#E11D48",
      ),
      towerSign: createFacadeBannerTexture(
        "AEGISMED MEDICAL CENTER",
        "SMART HOSPITAL · EDGE AI MONITORING",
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
        <meshStandardMaterial color="#DCE4EE" metalness={0.08} roughness={0.6} />
      </mesh>
      {/* Front Entrance Steps leading down to Ambulance Driveway */}
      <mesh position={[0, -0.19, 6.28]} receiveShadow>
        <boxGeometry args={[6.4, 0.14, 0.55]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.65} />
      </mesh>
      {/* Left Accessibility Wheelchair Ramp */}
      <mesh position={[-4.8, -0.14, 6.25]} rotation={[0.16, 0, 0]} receiveShadow>
        <boxGeometry args={[2.2, 0.08, 1.3]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.65} />
      </mesh>
      {/* Front Exterior Planter Boxes flanking Entrance */}
      {[-5.5, 5.5].map((px, i) => (
        <group key={`ep-${i}`} position={[px, -0.02, 5.75]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.8, 0.42, 0.55]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[1.6, 0.22, 0.42]} />
            <meshStandardMaterial color="#4D9A6A" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Main Bright Terrazzo Hospital Floor */}
      <mesh position={[0, 0, -0.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13.0, 10.8]} />
        <meshStandardMaterial
          map={textures.floor}
          color="#FFFFFF"
          roughness={0.38}
          metalness={0.06}
        />
      </mesh>

      {/* Perimeter Entrance Mat & Clean Floor Trim */}
      <mesh position={[0, 0.014, 5.15]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 0.65]} />
        <meshStandardMaterial color="#475569" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.012, 5.22]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.0, 0.07]} />
        <meshBasicMaterial color="#0284C7" />
      </mesh>

      {/* Architectural Corner Structural Columns (Always anchored) */}
      {[
        [-6.46, -5.42],
        [6.46, -5.42],
        [-6.46, 5.26],
        [6.46, 5.26],
      ].map(([cx, cz], i) => (
        <mesh key={`col-${i}`} position={[cx, 1.9, cz]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 3.82, 0.36]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} metalness={0.08} />
        </mesh>
      ))}

      {/* Back Architectural Wall (Clean Bright Clinical White + Warm Oak Accent Wall) */}
      <mesh position={[0, 1.88, -5.42]} castShadow receiveShadow>
        <boxGeometry args={[13.2, 3.76, 0.24]} />
        <meshStandardMaterial color="#F8FAFC" metalness={0.04} roughness={0.48} />
      </mesh>
      {/* Warm Oak Acoustic Slat Panel behind Frontdesk */}
      <mesh position={[-3.0, 1.9, -5.27]}>
        <boxGeometry args={[3.8, 3.1, 0.04]} />
        <meshStandardMaterial color="#DFBA8F" roughness={0.68} />
      </mesh>
      {/* Brushed Aluminum Wall Baseboard */}
      <mesh position={[0, 0.08, -5.28]}>
        <boxGeometry args={[12.8, 0.16, 0.04]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.3} roughness={0.4} />
      </mesh>
      {/* Clean Horizontal Wall Accent Line */}
      <mesh position={[-3.0, 3.2, -5.26]}>
        <boxGeometry args={[5.4, 0.055, 0.04]} />
        <meshStandardMaterial color="#0284C7" roughness={0.35} />
      </mesh>

      {/* Wall-Mounted Digital Waiting Queue / Triage Display Screen (Center Back Wall) */}
      <group position={[0.1, 2.25, -5.25]}>
        <mesh castShadow>
          <boxGeometry args={[2.15, 1.15, 0.08]} />
          <meshStandardMaterial color="#0F172A" metalness={0.4} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <planeGeometry args={[2.02, 1.02]} />
          <meshBasicMaterial map={textures.queueBoard} />
        </mesh>
      </group>

      {/* Left & Right Curtain-Wall Glass Side Walls with Low Solid Wainscot & Aluminum Mullions */}
      {[-6.46, 6.46].map((wx, sIdx) => (
        <group key={`sidewall-${sIdx}`} position={[wx, 0, -0.15]}>
          {/* Solid lower wainscot wall */}
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.2, 0.9, 10.6]} />
            <meshStandardMaterial color="#F1F5F9" roughness={0.5} />
          </mesh>
          {/* Upper clear architectural glass */}
          <mesh position={[0, 2.32, 0]}>
            <boxGeometry args={[0.08, 2.86, 10.6]} />
            <meshStandardMaterial color="#BAE6FD" transparent opacity={0.32} roughness={0.14} />
          </mesh>
          {/* Vertical Aluminum Window Mullions */}
          {[-3.4, -1.1, 1.1, 3.4].map((mz, mIdx) => (
            <mesh key={`sm-${mIdx}`} position={[0, 1.9, mz]} castShadow>
              <boxGeometry args={[0.14, 3.74, 0.12]} />
              <meshStandardMaterial color="#CBD5E1" metalness={0.4} roughness={0.32} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Floor Guidance Pathways & Zone Carpet Inlays */}
      <ClinicalFloorPathways />

      {/* Upgraded Frontdesk Triage Console */}
      <FrontdeskTriageConsole />

      {/* Upgraded Emergency / Doctor Room Entrance + Crash Cart */}
      <EmergencyDoctorEntrance signTex={textures.erDoorSign} />

      {/* Biophilic Corner Indoor Plants */}
      <IndoorPlanter position={[-5.7, 0, -4.6]} />
      <IndoorPlanter position={[-5.7, 0, 4.3]} />
      <IndoorPlanter position={[5.7, 0, 4.3]} />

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

      {/* Full Architectural Cutaway Upper Shell (2nd Floor, Canopy, Helipad, Front Glazed Wall) */}
      <CutawayHospitalUpperShell
        open={roofOpen}
        glassTex={textures.glass}
        helipadTex={textures.helipad}
        canopySignTex={textures.canopySign}
        towerSignTex={textures.towerSign}
      />
    </group>
  );
}
