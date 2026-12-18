"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { bakeColoredPart, bakeTexturedColoredPart, bakeTexturedPart, mergeBaked } from "./geoBatch";
import {
  createAsphaltTexture,
  createBarkTexture,
  createConcretePaverTexture,
  createContactShadowTexture,
  createFoliageTexture,
  createFountainWaterTexture,
  createGrassTexture,
  createPrecastConcreteFacadeTexture,
} from "./proceduralTextures";

/* -------------------------------------------------------------------------- */
/* Ultra-Batched Vertex-Colored & Merged Static Campus Geometries             */
/* Collapses the entire exterior campus (~300+ original meshes) into ~21 DC!  */
/* -------------------------------------------------------------------------- */

/** Single vertex-colored Ambulance geometry (26 meshes -> 1 draw call!) */
const AMBULANCE_SINGLE_GEO = mergeBaked([
  // White body + roof + cab + hood
  bakeColoredPart(new THREE.BoxGeometry(1.95, 1.52, 2.75), [0, 1.18, -0.45], "#F8FAFC"),
  bakeColoredPart(new THREE.BoxGeometry(1.78, 0.12, 2.58), [0, 1.98, -0.45], "#E2E8F0"),
  bakeColoredPart(new THREE.BoxGeometry(1.82, 1.16, 1.1), [0, 0.98, 1.38], "#F8FAFC"),
  bakeColoredPart(new THREE.BoxGeometry(1.76, 0.64, 0.55), [0, 0.72, 2.02], "#F1F5F9"),
  // Red medical livery + crosses + taillights
  bakeColoredPart(new THREE.BoxGeometry(2.0, 0.24, 2.79), [0, 0.92, -0.45], "#E11D48"),
  bakeColoredPart(new THREE.BoxGeometry(0.03, 0.42, 0.14), [-1.01, 1.45, -0.5], "#E11D48"),
  bakeColoredPart(new THREE.BoxGeometry(0.03, 0.14, 0.42), [-1.01, 1.45, -0.5], "#E11D48"),
  bakeColoredPart(new THREE.BoxGeometry(0.03, 0.42, 0.14), [1.01, 1.45, -0.5], "#E11D48"),
  bakeColoredPart(new THREE.BoxGeometry(0.03, 0.14, 0.42), [1.01, 1.45, -0.5], "#E11D48"),
  // Blue stripe
  bakeColoredPart(new THREE.BoxGeometry(2.0, 0.09, 2.79), [0, 0.72, -0.45], "#0284C7"),
  // Tinted windshield, grille, bumper, lightbar housing & 4 wheels
  bakeColoredPart(new THREE.BoxGeometry(1.64, 0.56, 0.06), [0, 1.24, 1.92], "#1E3A5F", [-0.28, 0, 0]),
  bakeColoredPart(new THREE.BoxGeometry(0.92, 0.22, 0.06), [0, 0.62, 2.3], "#1E293B"),
  bakeColoredPart(new THREE.BoxGeometry(1.84, 0.2, 0.14), [0, 0.42, 2.3], "#334155"),
  bakeColoredPart(new THREE.BoxGeometry(1.3, 0.12, 0.24), [0, 1.66, 1.32], "#1E293B"),
  bakeColoredPart(new THREE.BoxGeometry(0.46, 0.1, 0.18), [-0.36, 1.74, 1.32], "#E11D48"),
  bakeColoredPart(new THREE.BoxGeometry(0.46, 0.1, 0.18), [0.36, 1.74, 1.32], "#0284C7"),
  bakeColoredPart(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 8), [-0.98, 0.34, 1.52], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 8), [0.98, 0.34, 1.52], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 8), [-0.98, 0.34, -1.05], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 8), [0.98, 0.34, -1.05], "#0F172A", [0, 0, Math.PI / 2]),
]);

/** Single vertex-colored CityCar geometry (16 meshes -> 1 draw call!) */
const CAR_SINGLE_GEO = mergeBaked([
  bakeColoredPart(new THREE.BoxGeometry(1.52, 0.48, 3.3), [0, 0.48, 0], "#FFFFFF"),
  bakeColoredPart(new THREE.BoxGeometry(1.32, 0.44, 1.65), [0, 0.9, -0.12], "#93C5FD"),
  bakeColoredPart(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 8), [-0.8, 0.26, 1.0], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 8), [0.8, 0.26, 1.0], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 8), [-0.8, 0.26, -1.0], "#0F172A", [0, 0, Math.PI / 2]),
  bakeColoredPart(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 8), [0.8, 0.26, -1.0], "#0F172A", [0, 0, Math.PI / 2]),
]);

/** Single merged 3-cluster tree canopy (3 InstancedMeshes -> 1 InstancedMesh draw call!) */
const TREE_CROWN_CLUSTER_GEO = mergeBaked([
  bakeTexturedPart(new THREE.IcosahedronGeometry(0.92, 0), [0, 2.22, 0], undefined, [1.02, 0.9, 1.02]),
  bakeTexturedPart(new THREE.IcosahedronGeometry(0.86, 0), [-0.46, 1.85, 0.28], undefined, [0.72, 0.65, 0.72]),
  bakeTexturedPart(new THREE.IcosahedronGeometry(0.84, 0), [0.44, 1.9, -0.26], undefined, [0.68, 0.6, 0.68]),
]);

/** Single merged static campus street furniture (5 lamps + 8 bollards + 12 crosswalks + canopy + monument base -> 1 draw call!) */
const CAMPUS_FURNITURE_AND_MARKINGS_GEO = mergeBaked([
  // 5 Streetlamps
  ...[
    { pos: [-11.2, -0.22, 15.0] as [number, number, number], ry: -Math.PI / 2 },
    { pos: [15.8, -0.22, 15.0] as [number, number, number], ry: -Math.PI / 2 },
    { pos: [-5.5, -0.22, 22.0] as [number, number, number], ry: Math.PI / 2 },
    { pos: [16.5, -0.22, 22.0] as [number, number, number], ry: Math.PI / 2 },
    { pos: [-15.2, -0.22, -7.2] as [number, number, number], ry: Math.PI },
  ].flatMap(({ pos, ry }) => [
    bakeColoredPart(new THREE.CylinderGeometry(0.055, 0.085, 4.4, 6), [pos[0], pos[1] + 2.2, pos[2]], "#64748B"),
    bakeColoredPart(
      new THREE.BoxGeometry(0.95, 0.08, 0.14),
      [pos[0] + Math.cos(ry) * 0.45, pos[1] + 4.35, pos[2] - Math.sin(ry) * 0.45],
      "#64748B",
      [0, ry, 0],
    ),
  ]),
  // 8 Garden Bollards
  ...[
    [-2.4, -0.2, 10.6],
    [2.4, -0.2, 10.6],
    [-2.4, -0.2, 14.0],
    [2.4, -0.2, 14.0],
    [-4.2, -0.2, 12.3],
    [4.2, -0.2, 12.3],
    [-3.8, -0.2, 6.8],
    [3.8, -0.2, 6.8],
  ].flatMap(([bx, by, bz]) => [
    bakeColoredPart(new THREE.CylinderGeometry(0.06, 0.07, 0.68, 6), [bx, by + 0.34, bz], "#334155"),
    bakeColoredPart(new THREE.CylinderGeometry(0.064, 0.064, 0.11, 6), [bx, by + 0.64, bz], "#FEF3C7"),
  ]),
  // 12 Pedestrian Zebra Crosswalk Stripes
  ...[-1.8, -1.1, -0.4, 0.3, 1.0, 1.7].map((x) =>
    bakeColoredPart(new THREE.PlaneGeometry(0.38, 5.2), [x, -0.225, 18.4], "#F8FAFC", [-Math.PI / 2, 0, 0]),
  ),
  ...[-20.5, -19.8, -19.1, -18.4, -17.7, -17.0].map((x) =>
    bakeColoredPart(new THREE.PlaneGeometry(0.36, 2.2), [x, -0.215, 13.6], "#F8FAFC", [-Math.PI / 2, 0, 0]),
  ),
  // Emergency Red Curb + Visitor Parking Canopy Roof & Columns + Monument Base
  bakeColoredPart(new THREE.PlaneGeometry(6.8, 0.24), [2.2, -0.185, 6.72], "#E11D48", [-Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.BoxGeometry(5.8, 0.16, 8.8), [-12.6, 2.55, 4.6], "#F8FAFC"),
  ...[-3.4, 0, 3.4].map((pz) =>
    bakeColoredPart(new THREE.CylinderGeometry(0.09, 0.11, 2.75, 6), [-15.1, 1.18, 4.6 + pz], "#64748B"),
  ),
  bakeColoredPart(new THREE.BoxGeometry(2.95, 1.5, 0.28), [-6.0, 0.52, 14.4], "#E2E8F0", [0, 0.18, 0]),
  // Circular Fountain Lawn Medallion + Courtyard Lawns + 6 Hedges + 6 Cypresses
  bakeColoredPart(new THREE.CircleGeometry(3.9, 20), [0, -0.192, 12.3], "#B7D7B7", [-Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.PlaneGeometry(5.4, 13.5), [-10.4, -0.205, -0.8], "#B9D8B8", [-Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.PlaneGeometry(5.4, 13.5), [10.4, -0.205, -0.8], "#B9D8B8", [-Math.PI / 2, 0, 0]),
  ...[
    { pos: [-8.6, -0.05, 6.2] as [number, number, number], scale: [3.4, 0.55, 0.7] as [number, number, number] },
    { pos: [-11.5, -0.05, 9.6] as [number, number, number], scale: [0.7, 0.55, 4.2] as [number, number, number] },
    { pos: [16.4, -0.05, 6.2] as [number, number, number], scale: [0.7, 0.55, 4.8] as [number, number, number] },
    { pos: [-4.6, -0.05, 16.0] as [number, number, number], scale: [3.2, 0.45, 0.65] as [number, number, number] },
    { pos: [4.6, -0.05, 16.0] as [number, number, number], scale: [3.2, 0.45, 0.65] as [number, number, number] },
    { pos: [0, -0.05, -7.8] as [number, number, number], scale: [12.5, 0.6, 0.75] as [number, number, number] },
  ].map((h) => bakeColoredPart(new THREE.BoxGeometry(1, 1, 1), h.pos, "#4B8B61", undefined, h.scale)),
  ...[
    [-5.6, -0.24, 9.6],
    [5.6, -0.24, 9.6],
    [-5.6, -0.24, 15.0],
    [5.6, -0.24, 15.0],
    [-8.2, -0.24, 7.2],
    [7.8, -0.24, 6.2],
  ].map(([cx, cy, cz]) => bakeColoredPart(new THREE.ConeGeometry(0.42, 2.5, 7), [cx, cy + 1.35, cz], "#3D7854")),
  // Central Tiered Stone Water Fountain Basin + Pedestals + Curb
  bakeColoredPart(new THREE.CylinderGeometry(2.3, 2.42, 0.52, 18), [0, 0.06, 12.3], "#F8FAFC"),
  bakeColoredPart(new THREE.TorusGeometry(2.26, 0.11, 6, 18), [0, 0.32, 12.3], "#FFFFFF", [Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.CylinderGeometry(0.38, 0.5, 0.55, 10), [0, 0.52, 12.3], "#F1F5F9"),
  bakeColoredPart(new THREE.CylinderGeometry(1.05, 0.6, 0.24, 14), [0, 0.82, 12.3], "#FFFFFF"),
  bakeColoredPart(new THREE.CylinderGeometry(0.16, 0.24, 0.46, 8), [0, 1.18, 12.3], "#FFFFFF"),
  bakeColoredPart(new THREE.TorusGeometry(3.9, 0.1, 6, 20), [0, -0.12, 12.3], "#E2E8F0", [Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.PlaneGeometry(1.2, 8.2), [0, -0.185, 12.3], "#E2E8F0", [-Math.PI / 2, 0, 0]),
  bakeColoredPart(new THREE.PlaneGeometry(1.2, 8.2), [0, -0.184, 12.3], "#E2E8F0", [-Math.PI / 2, 0, Math.PI / 2]),
]);

/** Merged static asphalt pads (driveways, parking bays, intersection, back road -> 1 draw call!) */
const CAMPUS_ASPHALT_PADS_GEO = mergeBaked([
  bakeTexturedPart(new THREE.PlaneGeometry(21.5, 3.2), [0, -0.204, 8.2], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(3.4, 7.6), [-8.6, -0.204, 12.2], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(3.4, 7.6), [8.6, -0.204, 12.2], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(7.2, 7.0), [-18.8, -0.228, 18.4], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(95, 5.0), [4, -0.26, -13.0], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(9.4, 5.8), [13.2, -0.2, 8.6], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(6.4, 9.6), [-12.6, -0.2, 4.6], [-Math.PI / 2, 0, 0]),
]);

/** Merged main boulevard + cross-street roads (2 -> 1 draw call!) */
const CAMPUS_ROADS_GEO = mergeBaked([
  bakeTexturedPart(new THREE.PlaneGeometry(124, 6.6), [0, -0.26, 18.4], [-Math.PI / 2, 0, 0]),
  bakeTexturedPart(new THREE.PlaneGeometry(112, 6.4), [-18.8, -0.245, 0], [-Math.PI / 2, 0, Math.PI / 2]),
]);

/** Merged concrete plaza & boulevard sidewalk (2 -> 1 draw call!) */
const CAMPUS_PLAZA_GEO = mergeBaked([
  bakeTexturedPart(new THREE.BoxGeometry(30.5, 0.14, 24.4), [0, -0.29, 2.2]),
  bakeTexturedPart(new THREE.BoxGeometry(124, 0.14, 3.8), [0, -0.29, 23.6]),
]);

/** Merged fountain parabolic jets (1 draw call) */
const FOUNTAIN_JETS_GEO = mergeBaked([
  bakeTexturedPart(new THREE.CylinderGeometry(0.04, 0.14, 0.72, 6), [0, 0.34, 0]),
  ...[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ang) =>
    bakeTexturedPart(
      new THREE.TorusGeometry(0.68, 0.032, 5, 10, Math.PI),
      [Math.cos(ang) * 0.72, -0.45, Math.sin(ang) * 0.72],
      [0, -ang, 0],
    ),
  ),
]);

/** Single vertex-colored Visitor geometry (head + torso + legs -> 1 InstancedMesh draw call!) */
const VISITOR_SINGLE_GEO = mergeBaked([
  bakeColoredPart(new THREE.CylinderGeometry(0.1, 0.11, 0.72, 6), [0, 0.38, 0], "#334155"),
  bakeColoredPart(new THREE.CylinderGeometry(0.14, 0.12, 0.56, 6), [0, 1.0, 0], "#FFFFFF"),
  bakeColoredPart(new THREE.SphereGeometry(0.11, 6, 6), [0, 1.44, 0], "#E6BE9A"),
]);

const ENV_BOX_UNIT = new THREE.BoxGeometry(1, 1, 1);

function createRoadTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.fillStyle = "#3E4A5C";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
  ctx.fillRect(0, 22, w, 27);
  ctx.fillRect(0, h - 49, w, 27);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(226, 232, 240, 0.08)" : "rgba(15, 23, 42, 0.14)";
    ctx.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
  }
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(0, 6, w, 3);
  ctx.fillRect(0, h - 9, w, 3);
  ctx.fillStyle = "#FDE68A";
  for (let x = 10; x < w; x += 42) ctx.fillRect(x, h / 2 - 2, 22, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CAMPUS_TREES: { pos: [number, number, number]; scale: number; tint: string }[] = [
  { pos: [-9.2, -0.26, 5.4], scale: 1.05, tint: "#5E966C" },
  { pos: [-10.6, -0.26, 0.2], scale: 1.0, tint: "#4F855E" },
  { pos: [-9.8, -0.26, -4.6], scale: 1.12, tint: "#6AA476" },
  { pos: [-8.6, -0.26, -8.8], scale: 1.04, tint: "#5E966C" },
  { pos: [9.4, -0.26, -4.4], scale: 1.15, tint: "#4F855E" },
  { pos: [8.8, -0.26, -8.8], scale: 1.02, tint: "#6AA476" },
  { pos: [11.6, -0.26, 0.5], scale: 0.96, tint: "#5E966C" },
  { pos: [-6.8, -0.26, 11.4], scale: 0.95, tint: "#6AA476" },
  { pos: [6.8, -0.26, 11.4], scale: 0.98, tint: "#538B62" },
  { pos: [-11.8, -0.26, 12.6], scale: 1.08, tint: "#5E966C" },
  { pos: [16.8, -0.26, 12.2], scale: 1.05, tint: "#6AA476" },
  { pos: [-15.0, -0.26, 22.8], scale: 1.1, tint: "#4F855E" },
  { pos: [-7.0, -0.26, 22.8], scale: 1.0, tint: "#6AA476" },
  { pos: [2.5, -0.26, 22.8], scale: 1.05, tint: "#5E966C" },
  { pos: [11.5, -0.26, 22.8], scale: 1.08, tint: "#4F855E" },
  { pos: [20.5, -0.26, 22.8], scale: 1.02, tint: "#6AA476" },
  { pos: [-24.5, -0.26, 22.8], scale: 1.05, tint: "#5E966C" },
  { pos: [-23.4, -0.26, -1.5], scale: 1.08, tint: "#5E966C" },
  { pos: [-23.4, -0.26, 7.5], scale: 0.98, tint: "#6AA476" },
  { pos: [-23.4, -0.26, 14.5], scale: 1.04, tint: "#4F855E" },
  { pos: [-23.4, -0.26, -10.5], scale: 1.1, tint: "#538B62" },
  { pos: [-14.0, -0.26, -15.6], scale: 1.12, tint: "#5E966C" },
  { pos: [-4.0, -0.26, -15.6], scale: 1.06, tint: "#6AA476" },
  { pos: [6.0, -0.26, -15.6], scale: 1.1, tint: "#4F855E" },
  { pos: [16.5, -0.26, -15.6], scale: 1.05, tint: "#5E966C" },
  { pos: [22.5, -0.26, 4.5], scale: 1.02, tint: "#6AA476" },
  { pos: [22.5, -0.26, 13.0], scale: 1.08, tint: "#4F855E" },
  { pos: [24.8, -0.26, -4.5], scale: 1.0, tint: "#5E966C" },
];

interface BuildingSpec {
  pos: [number, number, number];
  size: [number, number, number];
  variant: "brick" | "concrete" | "limestone" | "glass";
  rooftopHvac?: boolean;
  steppedCrown?: boolean;
  awningColor?: string;
}

const CITY_BUILDINGS: BuildingSpec[] = [
  { pos: [-12.5, 0, -21.5], size: [9.5, 11.8, 7.6], variant: "brick", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [0.5, 0, -23.5], size: [11.2, 18.5, 8.6], variant: "glass", rooftopHvac: true, steppedCrown: true },
  { pos: [13.5, 0, -20.5], size: [9.4, 13.5, 7.5], variant: "limestone", rooftopHvac: true, awningColor: "#059669" },
  { pos: [-25.5, 0, -22.5], size: [9.2, 15.5, 8.2], variant: "concrete", rooftopHvac: true },
  { pos: [26.0, 0, -22.5], size: [9.5, 12.2, 8.0], variant: "brick", awningColor: "#0F766E" },
  { pos: [-28, 0, -35], size: [10.0, 23.0, 9.0], variant: "concrete", steppedCrown: true },
  { pos: [-15, 0, -36], size: [10.8, 28.0, 9.2], variant: "glass", steppedCrown: true },
  { pos: [-2, 0, -37], size: [11.0, 32.0, 9.5], variant: "glass", steppedCrown: true },
  { pos: [12, 0, -36], size: [10.2, 24.5, 8.8], variant: "concrete", steppedCrown: true },
  { pos: [26, 0, -35], size: [9.8, 20.0, 8.5], variant: "limestone", rooftopHvac: true },
  { pos: [22.8, 0, -6.5], size: [8.6, 9.5, 10.2], variant: "brick", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [33.5, 0, -11.5], size: [9.0, 21.0, 8.8], variant: "glass", steppedCrown: true },
  { pos: [33.5, 0, 1.5], size: [8.4, 13.0, 8.2], variant: "limestone", rooftopHvac: true },
  { pos: [33.5, 0, 13.5], size: [8.6, 10.5, 8.2], variant: "concrete", awningColor: "#0D9488" },
  { pos: [25.0, 0, 29.0], size: [9.4, 12.0, 8.2], variant: "brick" },
  { pos: [-28.5, 0, -8.5], size: [8.6, 12.8, 9.4], variant: "limestone", rooftopHvac: true, awningColor: "#0284C7" },
  { pos: [-28.5, 0, 4.5], size: [8.2, 10.2, 8.4], variant: "brick", awningColor: "#E11D48" },
  { pos: [-28.5, 0, 15.0], size: [8.2, 9.2, 8.0], variant: "concrete" },
  { pos: [-40.0, 0, -14.5], size: [9.8, 24.0, 9.2], variant: "glass", steppedCrown: true },
  { pos: [-39.5, 0, 0.5], size: [9.2, 16.5, 8.6], variant: "concrete", rooftopHvac: true },
  { pos: [-39.5, 0, 13.5], size: [9.0, 13.5, 8.4], variant: "limestone" },
  { pos: [-17, 0, 45], size: [10.2, 13.0, 8.2], variant: "limestone" },
  { pos: [0, 0, 46], size: [11.0, 15.0, 8.4], variant: "concrete" },
  { pos: [17, 0, 45], size: [10.0, 11.5, 8.2], variant: "brick" },
];

/** 24 Textured City Buildings merged into 1 single vertex-tinted facade mesh + 1 merged trim/HVAC/awning mesh (5 -> 2 -> 1+1 draw calls!) */
const VARIANT_TINT: Record<BuildingSpec["variant"], string> = {
  brick: "#E0BBA7",
  concrete: "#DCE4EE",
  limestone: "#F1EAE0",
  glass: "#C4DFF6",
};

const CITY_BUILDINGS_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (const b of CITY_BUILDINGS) {
    const [w, h, d] = b.size;
    const bx = b.pos[0];
    const bz = b.pos[2];
    const tint = VARIANT_TINT[b.variant];
    parts.push(bakeTexturedColoredPart(new THREE.BoxGeometry(1, 1, 1), [bx, h / 2 - 0.28, bz], tint, undefined, [w, h, d]));
    if (b.steppedCrown) {
      parts.push(
        bakeTexturedColoredPart(
          new THREE.BoxGeometry(1, 1, 1),
          [bx, h + 1.17, bz],
          tint,
          undefined,
          [w * 0.72, 2.4, d * 0.72],
        ),
      );
    }
  }
  return mergeBaked(parts);
})();

const CITY_ACCENTS_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (const b of CITY_BUILDINGS) {
    const [w, h, d] = b.size;
    const bx = b.pos[0];
    const bz = b.pos[2];
    parts.push(bakeColoredPart(new THREE.BoxGeometry(1, 1, 1), [bx, h - 0.1, bz], "#E2E8F0", undefined, [w + 0.28, 0.36, d + 0.28]));
    if (b.rooftopHvac) {
      parts.push(
        bakeColoredPart(
          new THREE.BoxGeometry(1, 1, 1),
          [bx + w * 0.16, h + 0.47, bz - d * 0.12],
          "#CBD5E1",
          undefined,
          [w * 0.34, 0.85, d * 0.3],
        ),
      );
    }
    if (b.awningColor) {
      parts.push(
        bakeColoredPart(
          new THREE.BoxGeometry(1, 1, 1),
          [bx, 1.92, bz + d / 2 + 0.42],
          b.awningColor,
          undefined,
          [w * 0.78, 0.22, 0.85],
        ),
      );
    }
  }
  return mergeBaked(parts);
})();

const MONUMENT_SIGN_FACES_GEO = mergeBaked([
  bakeTexturedPart(new THREE.PlaneGeometry(2.72, 1.18), [0, 1.05, 0.165]),
  bakeTexturedPart(new THREE.PlaneGeometry(2.72, 1.18), [0, 1.05, -0.165], [0, Math.PI, 0]),
]);

/** 28 Multi-Cluster Trees + Ground Shadows in ONLY 3 draw calls! */
function InstancedTrees({
  foliageTex,
  barkTex,
  contactShadowTex,
}: {
  foliageTex?: THREE.CanvasTexture;
  barkTex?: THREE.CanvasTexture;
  contactShadowTex?: THREE.CanvasTexture;
}) {
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    CAMPUS_TREES.forEach((t, i) => {
      dummy.position.set(t.pos[0], t.pos[1] + 0.05, t.pos[2]);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(t.scale * 2.25, t.scale * 2.25, 1);
      dummy.updateMatrix();
      shadowRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.pos[0], t.pos[1] + 0.8 * t.scale, t.pos[2]);
      dummy.rotation.set(0, i * 0.5, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.pos[0], t.pos[1], t.pos[2]);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      crownRef.current?.setMatrixAt(i, dummy.matrix);
      crownRef.current?.setColorAt(i, color.set(t.tint));
    });
    [shadowRef, trunkRef, crownRef].forEach((r) => {
      if (r.current) {
        r.current.instanceMatrix.needsUpdate = true;
        if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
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
        <cylinderGeometry args={[0.1, 0.17, 1.6, 6]} />
        <meshLambertMaterial map={barkTex} color="#FFFFFF" />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[TREE_CROWN_CLUSTER_GEO, undefined, CAMPUS_TREES.length]}>
        <meshLambertMaterial map={foliageTex} color="#FFFFFF" />
      </instancedMesh>
    </group>
  );
}

/**
 * ALL Campus Vehicles & Animated Elements in 1 SINGLE unified useFrame & ONLY 5 draw calls!
 * - 4 Ambulances (3 parked + 1 cruising around curved driveway) -> 1 InstancedMesh!
 * - 6 Cars (3 parked + 3 boulevard traffic) -> 1 InstancedMesh!
 * - 3 Strolling Plaza Visitors -> 1 InstancedMesh!
 * - Fountain shimmering water + jets -> 2 meshes!
 */
function UnifiedAnimatedCampusProps({
  waterTex,
}: {
  waterTex?: THREE.CanvasTexture;
}) {
  const ambRef = useRef<THREE.InstancedMesh>(null);
  const carRef = useRef<THREE.InstancedMesh>(null);
  const visitorRef = useRef<THREE.InstancedMesh>(null);
  const waterRef = useRef<THREE.Mesh>(null);
  const jetsRef = useRef<THREE.Mesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const posTmp = useMemo(() => new THREE.Vector3(), []);
  const tanTmp = useMemo(() => new THREE.Vector3(), []);
  const cruiseCurve = useMemo(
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

  const trafficRef = useRef([
    { x: -18, z: 19.6, rotY: Math.PI / 2, vx: 4.4, vz: 0 },
    { x: 22, z: 17.2, rotY: -Math.PI / 2, vx: -3.8, vz: 0 },
    { x: -20.2, z: -10, rotY: 0, vx: 0, vz: 3.5 },
  ]);

  useEffect(() => {
    const col = new THREE.Color();
    // 3 parked ambulances (indices 0..2); index 3 is cruising ambulance updated in useFrame
    [
      [10.3, -0.18, 8.8],
      [13.2, -0.18, 8.8],
      [16.1, -0.18, 8.8],
    ].forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ambRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (ambRef.current) ambRef.current.instanceMatrix.needsUpdate = true;

    // 3 parked cars (indices 0..2) + 3 moving traffic cars (indices 3..5)
    const carColors = ["#0EA5E9", "#CBD5E1", "#475569", "#38BDF8", "#F8FAFC", "#94A3B8"];
    [
      [-12.4, -0.2, 1.9],
      [-12.4, -0.2, 4.6],
      [-12.4, -0.2, 7.3],
    ].forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carRef.current?.setMatrixAt(i, dummy.matrix);
    });
    carColors.forEach((hex, i) => carRef.current?.setColorAt(i, col.set(hex)));
    if (carRef.current) {
      carRef.current.instanceMatrix.needsUpdate = true;
      if (carRef.current.instanceColor) carRef.current.instanceColor.needsUpdate = true;
    }

    ["#0284C7", "#0D9488", "#6366F1"].forEach((hex, i) => visitorRef.current?.setColorAt(i, col.set(hex)));
    if (visitorRef.current?.instanceColor) visitorRef.current.instanceColor.needsUpdate = true;
  }, [dummy]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // 1. Cruising ambulance (instance 3)
    if (ambRef.current) {
      const u = (t * 0.045) % 1;
      cruiseCurve.getPointAt(u, posTmp);
      cruiseCurve.getTangentAt(u, tanTmp);
      dummy.position.copy(posTmp);
      dummy.rotation.set(0, Math.atan2(tanTmp.x, tanTmp.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ambRef.current.setMatrixAt(3, dummy.matrix);
      ambRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. Boulevard traffic (instances 3..5)
    if (carRef.current) {
      const list = trafficRef.current;
      for (let i = 0; i < 3; i++) {
        const c = list[i];
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        if (c.vx > 0 && c.x > 46) c.x = -46;
        if (c.vx < 0 && c.x < -46) c.x = 46;
        if (c.vz > 0 && c.z > 42) c.z = -36;
        dummy.position.set(c.x, -0.22, c.z);
        dummy.rotation.set(0, c.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        carRef.current.setMatrixAt(3 + i, dummy.matrix);
      }
      carRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Strolling plaza visitors (instances 0..2)
    if (visitorRef.current) {
      const coords: [number, number, number, number][] = [
        [-2.8 + Math.sin(t * 0.42) * 2.2, -0.18 + Math.abs(Math.sin(t * 4.5)) * 0.04, 6.55, Math.cos(t * 0.42) > 0 ? Math.PI / 2 : -Math.PI / 2],
        [-4.8, -0.18 + Math.abs(Math.sin(t * 4.1)) * 0.04, 9.4 + Math.sin(t * 0.34 + 1.6) * 1.4, Math.cos(t * 0.34 + 1.6) > 0 ? 0 : Math.PI],
        [3.2 + Math.sin(t * 0.38 + 3.1) * 1.8, -0.18 + Math.abs(Math.sin(t * 4.4)) * 0.04, 6.65, Math.cos(t * 0.38 + 3.1) > 0 ? Math.PI / 2 : -Math.PI / 2],
      ];
      for (let i = 0; i < 3; i++) {
        dummy.position.set(coords[i][0], coords[i][1], coords[i][2]);
        dummy.rotation.set(0, coords[i][3], 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        visitorRef.current.setMatrixAt(i, dummy.matrix);
      }
      visitorRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. Courtyard fountain water shimmer & jets
    if (waterRef.current) waterRef.current.rotation.z += dt * 0.22;
    if (jetsRef.current) {
      jetsRef.current.scale.set(1, 0.9 + Math.sin(t * 5.2) * 0.12, 1);
    }
  });

  return (
    <group>
      <instancedMesh ref={ambRef} args={[AMBULANCE_SINGLE_GEO, undefined, 4]}>
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={carRef} args={[CAR_SINGLE_GEO, undefined, 6]}>
        <meshLambertMaterial vertexColors color="#FFFFFF" />
      </instancedMesh>
      <instancedMesh ref={visitorRef} args={[VISITOR_SINGLE_GEO, undefined, 3]}>
        <meshLambertMaterial vertexColors color="#FFFFFF" />
      </instancedMesh>
      <mesh ref={waterRef} position={[0, 0.25, 12.3]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.16, 18]} />
        <meshStandardMaterial map={waterTex} roughness={0.18} metalness={0.18} color="#FFFFFF" />
      </mesh>
      <mesh ref={jetsRef} position={[0, 1.36, 12.3]} geometry={FOUNTAIN_JETS_GEO}>
        <meshBasicMaterial color="#BAE6FD" transparent opacity={0.74} depthWrite={false} />
      </mesh>
    </group>
  );
}

function HospitalEnvironment() {
  const roadTex = useMemo(() => createRoadTexture(), []);
  const signTex = useMemo(() => createMonumentSignTexture(), []);
  const envTex = useMemo(
    () => ({
      grass: createGrassTexture(26, 26),
      paverPlaza: createConcretePaverTexture(9, 7),
      asphaltDrive: createAsphaltTexture(6, 2),
      foliage: createFoliageTexture(),
      bark: createBarkTexture(),
      water: createFountainWaterTexture(),
      contactShadow: createContactShadowTexture(),
    }),
    [],
  );
  const cityFacadeTex = useMemo(() => createPrecastConcreteFacadeTexture(), []);

  useEffect(() => {
    return () => {
      roadTex?.dispose();
      signTex?.dispose();
      cityFacadeTex?.dispose();
      Object.values(envTex).forEach((t) => t?.dispose());
    };
  }, [roadTex, signTex, envTex, cityFacadeTex]);

  return (
    <group>
      {/* 1. Park Ground Plane */}
      <mesh position={[0, -0.36, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[175, 175]} />
        <meshLambertMaterial map={envTex.grass} color="#FFFFFF" />
      </mesh>

      {/* 2. Merged Concrete Plaza & Boulevard Sidewalk */}
      <mesh geometry={CAMPUS_PLAZA_GEO} receiveShadow>
        <meshLambertMaterial map={envTex.paverPlaza} color="#FFFFFF" />
      </mesh>

      {/* 3. Merged Asphalt Driveways & Parking Bays */}
      <mesh geometry={CAMPUS_ASPHALT_PADS_GEO} receiveShadow>
        <meshLambertMaterial map={envTex.asphaltDrive} color="#FFFFFF" />
      </mesh>

      {/* 4. Merged City Boulevard & Cross-Street */}
      <mesh geometry={CAMPUS_ROADS_GEO}>
        <meshLambertMaterial map={roadTex} color="#FFFFFF" />
      </mesh>

      {/* 5. Merged Static Campus Furniture, Fountain Stone, Crosswalks, Hedges, Cypresses, Lamps, Bollards & Canopy */}
      <mesh geometry={CAMPUS_FURNITURE_AND_MARKINGS_GEO}>
        <meshLambertMaterial vertexColors />
      </mesh>

      {/* 6. Roadside Monument Sign Faces (2 planes -> 1 draw call) */}
      <mesh position={[-6.0, -0.2, 14.4]} rotation={[0, 0.18, 0]} geometry={MONUMENT_SIGN_FACES_GEO}>
        <meshBasicMaterial map={signTex} polygonOffset polygonOffsetFactor={-2} />
      </mesh>

      {/* 7-11. All Animated Vehicles (4 Ambulances, 6 Cars, 3 Visitors) + Fountain Water & Jets */}
      <UnifiedAnimatedCampusProps waterTex={envTex.water} />

      {/* 12-13. 24 Textured City Buildings + Rooftop/Awning Accents (2 draw calls total!) */}
      <mesh geometry={CITY_BUILDINGS_GEO}>
        <meshLambertMaterial map={cityFacadeTex} vertexColors />
      </mesh>
      <mesh geometry={CITY_ACCENTS_GEO}>
        <meshLambertMaterial vertexColors />
      </mesh>

      {/* 14-16. 28 Multi-Cluster Trees + Shadows (3 InstancedMesh draw calls) */}
      <InstancedTrees
        foliageTex={envTex.foliage}
        barkTex={envTex.bark}
        contactShadowTex={envTex.contactShadow}
      />
    </group>
  );
}

export default memo(HospitalEnvironment);
