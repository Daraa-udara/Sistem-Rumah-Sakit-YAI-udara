"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta } from "@/lib/status";
import { bakeAtlasPlane, bakeColoredPart, bakeTexturedPart, mergeBaked } from "./geoBatch";
import {
  createClinicalTerrazzoTexture,
  createContactShadowTexture,
  createMarbleCounterTexture,
  createOakWoodTexture,
  createSeatFabricTexture,
} from "./proceduralTextures";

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

const TANDEM_BENCH_CENTERS: [number, number][] = [
  [-2.975, -1.5],
  [-2.975, 1.55],
  [2.975, -1.5],
  [2.975, 1.55],
];

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* -------------------------------------------------------------------------- */
/* Pre-Merged Static Architectural Geometries (~190 meshes -> ~22 draw calls) */
/* -------------------------------------------------------------------------- */

const BENCH_AND_SEAT_MERGED = (() => {
  const seatFabric = mergeBaked([
    bakeTexturedPart(new THREE.BoxGeometry(0.86, 0.11, 0.72), [0, 0.45, 0.04]),
    bakeTexturedPart(new THREE.CylinderGeometry(0.055, 0.055, 0.86, 8), [0, 0.445, 0.39], [0, 0, Math.PI / 2]),
    bakeTexturedPart(new THREE.BoxGeometry(0.84, 0.66, 0.1), [0, 0.83, -0.3], [-0.13, 0, 0]),
  ]);

  const seatStatusBars = mergeBaked([
    bakeTexturedPart(new THREE.BoxGeometry(0.76, 0.032, 0.04), [0, 1.155, -0.345]),
    bakeTexturedPart(new THREE.BoxGeometry(0.52, 0.012, 0.055), [0, 0.022, 0.56]),
  ]);

  return { seatFabric, seatStatusBars };
})();

/** Merged Frontdesk Curved Marble Counter + Top (1 draw call) */
const FRONTDESK_MARBLE_GEO = (() => {
  const { x, z, width, depth, height } = FRONTDESK_STATION;
  const radius = depth / 2;
  return mergeBaked([
    bakeTexturedPart(new THREE.BoxGeometry(width, height - 0.1, depth), [x, height / 2 + 0.05, z]),
    bakeTexturedPart(new THREE.CylinderGeometry(radius, radius, height - 0.1, 12), [x - width / 2, height / 2 + 0.05, z]),
    bakeTexturedPart(new THREE.CylinderGeometry(radius, radius, height - 0.1, 12), [x + width / 2, height / 2 + 0.05, z]),
    bakeTexturedPart(new THREE.BoxGeometry(width + 0.12, 0.055, depth + 0.14), [x, height + 0.028, z]),
    bakeTexturedPart(new THREE.CylinderGeometry(radius + 0.07, radius + 0.07, 0.055, 12), [x - width / 2 - 0.06, height + 0.028, z]),
    bakeTexturedPart(new THREE.CylinderGeometry(radius + 0.07, radius + 0.07, 0.055, 12), [x + width / 2 + 0.06, height + 0.028, z]),
  ]);
})();

/** Merged Interior Warm Oak Slats (Frontdesk Apron + Back Reception Feature Wall -> 1 draw call) */
const INTERIOR_OAK_GEO = mergeBaked([
  bakeTexturedPart(
    new THREE.BoxGeometry(FRONTDESK_STATION.width - 0.16, 0.66, 0.035),
    [FRONTDESK_STATION.x, 0.54, FRONTDESK_STATION.z + FRONTDESK_STATION.depth / 2 + 0.02],
  ),
  bakeTexturedPart(new THREE.BoxGeometry(3.9, 3.1, 0.04), [-3.3, 1.9, -5.26]),
]);

/** Merged ALL Static Waiting Room Interior Architecture, Props, Pathways, Wheelchair, Crash Cart, Planters & Camera Mounts (~90 meshes -> 1 SINGLE DRAW CALL!) */
const INTERIOR_STATIC_BATCH_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const { x: fx, z: fz, width: fw, depth: fd, height: fh } = FRONTDESK_STATION;
  const { x: dx, z: dz, width: dw, height: dh } = DOCTOR_DOOR;

  // Plinth, steps, accessibility ramp & front exterior planters
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(14.4, 0.26, 12.2), [0, -0.14, -0.05], "#E2E8F0"),
    bakeColoredPart(new THREE.BoxGeometry(6.4, 0.14, 0.55), [0, -0.19, 6.28], "#CBD5E1"),
    bakeColoredPart(new THREE.BoxGeometry(2.2, 0.08, 1.3), [-4.8, -0.14, 6.25], "#CBD5E1", [0.16, 0, 0]),
  );
  [-5.5, 5.5].forEach((px) => {
    parts.push(
      bakeColoredPart(new THREE.BoxGeometry(1.8, 0.42, 0.55), [px, -0.02, 5.75], "#F8FAFC"),
      bakeColoredPart(new THREE.BoxGeometry(1.6, 0.22, 0.42), [px, 0.26, 5.75], "#4D9A6A"),
    );
  });

  // Entry mat, Zone A/B woven rugs & clinical floor pathways
  parts.push(
    bakeColoredPart(new THREE.PlaneGeometry(3.6, 0.65), [0, 0.016, 5.15], "#475569", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(13.0, 0.07), [0, 0.015, 5.22], "#0284C7", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(4.4, 5.1), [-3.0, 0.008, 0.05], "#E2F0FC", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(4.4, 5.1), [3.0, 0.008, 0.05], "#ECE6FC", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(0.14, 7.4), [0, 0.018, 0.55], "#0284C7", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.CircleGeometry(0.22, 12), [0, 0.019, -3.15], "#0284C7", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(3.24, 0.14), [1.55, 0.018, -3.15], "#E11D48", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(0.14, 2.04), [3.1, 0.018, -4.1], "#E11D48", [-Math.PI / 2, 0, 0]),
    bakeColoredPart(new THREE.PlaneGeometry(3.0, 0.12), [-1.5, 0.018, -3.15], "#7C3AED", [-Math.PI / 2, 0, 0]),
  );

  // Rear structural columns, back wall, cutaway section caps, baseboard, side knee walls & queue board bezel
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(0.36, 3.82, 0.36), [-6.46, 1.9, -5.42], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(0.36, 3.82, 0.36), [6.46, 1.9, -5.42], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(13.2, 3.76, 0.24), [0, 1.88, -5.42], "#F8FAFC"),
    bakeColoredPart(new THREE.BoxGeometry(13.28, 0.06, 0.28), [0, 3.79, -5.42], "#334155"),
    bakeColoredPart(new THREE.BoxGeometry(12.8, 0.16, 0.04), [0, 0.08, -5.27], "#CBD5E1"),
    bakeColoredPart(new THREE.BoxGeometry(4.2, 0.06, 0.05), [-3.3, 3.48, -5.24], "#0284C7"),
    bakeColoredPart(new THREE.BoxGeometry(2.15, 1.15, 0.08), [0.1, 2.25, -5.24], "#0F172A"),
  );
  [-6.46, 6.46].forEach((wx) => {
    parts.push(
      bakeColoredPart(new THREE.BoxGeometry(0.2, 0.9, 10.6), [wx, 0.45, -0.15], "#F8FAFC"),
      bakeColoredPart(new THREE.BoxGeometry(0.25, 0.055, 10.66), [wx, 0.925, -0.15], "#334155"),
    );
  });

  // Frontdesk toe-kick, cyan LED strip, clamps, desk lamp & monitor bezels/stands
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(fw - 0.08, 0.12, fd - 0.1), [fx, 0.06, fz], "#334155"),
    bakeColoredPart(new THREE.BoxGeometry(fw - 0.04, 0.035, 0.03), [fx, fh - 0.04, fz + fd / 2 + 0.03], "#0EA5E9"),
    ...[-1.1, 0, 1.1].map((sx) =>
      bakeColoredPart(new THREE.BoxGeometry(0.045, 0.14, 0.045), [fx + sx, fh + 0.12, fz + fd / 2 - 0.01], "#94A3B8"),
    ),
    bakeColoredPart(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 8), [fx - 1.25, fh + 0.08, fz - 0.04], "#334155"),
    bakeColoredPart(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 6), [fx - 1.25, fh + 0.25, fz - 0.06], "#475569", [0.14, 0, 0]),
    bakeColoredPart(new THREE.ConeGeometry(0.085, 0.09, 8), [fx - 1.22, fh + 0.41, fz], "#1E293B", [0.25, 0, -0.25]),
  );
  [-0.6, 0.56].forEach((mx, i) => {
    const ry = i === 0 ? 0.16 : -0.16;
    parts.push(
      bakeColoredPart(new THREE.BoxGeometry(0.12, 0.12, 0.06), [fx + mx, fh + 0.08, fz - 0.1], "#475569"),
      bakeColoredPart(new THREE.BoxGeometry(0.68, 0.4, 0.03), [fx + mx, fh + 0.24, fz - 0.08], "#1E293B", [0.2, ry, 0]),
    );
  });

  // Emergency Doctor Door frame, leaves, glass, transom housing & Red Crash Cart
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(dw + 0.32, dh + 0.18, 0.26), [dx, dh / 2, dz], "#94A3B8"),
    bakeColoredPart(new THREE.BoxGeometry(dw + 0.5, 0.48, 0.14), [dx, dh + 0.38, dz + 0.14], "#BE123C"),
    ...[-1, 1].flatMap((side) => [
      bakeColoredPart(new THREE.BoxGeometry(dw * 0.46, dh - 0.14, 0.06), [dx + side * dw * 0.245, dh / 2 - 0.04, dz + 0.06], "#FFF1F2"),
      bakeColoredPart(new THREE.PlaneGeometry(0.52, 0.95), [dx + side * dw * 0.245, dh / 2 + 0.31, dz + 0.11], "#BAE6FD"),
      bakeColoredPart(new THREE.PlaneGeometry(dw * 0.44, 0.45), [dx + side * dw * 0.245, dh / 2 - 0.96, dz + 0.11], "#CBD5E1"),
      bakeColoredPart(new THREE.BoxGeometry(0.05, dh, 0.04), [dx + side * (dw / 2 + 0.16), dh / 2, dz + 0.15], "#E11D48"),
    ]),
    // Mobile Red Crash Cart beside ER Door
    bakeColoredPart(new THREE.BoxGeometry(0.68, 0.78, 0.48), [dx + 1.95, 0.46, dz + 0.55], "#E11D48"),
    ...[0.24, 0.46, 0.68].map((dy) =>
      bakeColoredPart(new THREE.BoxGeometry(0.56, 0.16, 0.02), [dx + 1.95, dy, dz + 0.805], "#FFFFFF"),
    ),
    bakeColoredPart(new THREE.BoxGeometry(0.42, 0.26, 0.26), [dx + 1.95, 0.98, dz + 0.55], "#F8FAFC"),
    bakeColoredPart(new THREE.PlaneGeometry(0.32, 0.18), [dx + 1.95, 0.99, dz + 0.7], "#0EA5E9"),
  );

  // 3 Indoor Architectural Planters
  [
    [-5.7, -4.6],
    [-5.7, 4.3],
    [5.7, 4.3],
  ].forEach(([px, pz]) => {
    parts.push(
      bakeColoredPart(new THREE.CylinderGeometry(0.28, 0.22, 0.56, 10), [px, 0.28, pz], "#F8FAFC"),
      bakeColoredPart(new THREE.IcosahedronGeometry(0.28, 0), [px, 0.78, pz], "#3E825A"),
      bakeColoredPart(new THREE.IcosahedronGeometry(0.2, 0), [px - 0.14, 0.68, pz + 0.12], "#4F966B"),
      bakeColoredPart(new THREE.IcosahedronGeometry(0.21, 0), [px + 0.15, 0.72, pz - 0.09], "#35734E"),
    );
  });

  // Hand-Sanitizer Stand
  parts.push(
    bakeColoredPart(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 10), [-5.55, 0.025, 1.55], "#64748B"),
    bakeColoredPart(new THREE.CylinderGeometry(0.032, 0.036, 1.2, 8), [-5.55, 0.62, 1.55], "#CBD5E1"),
    bakeColoredPart(new THREE.BoxGeometry(0.16, 0.28, 0.12), [-5.55, 1.15, 1.61], "#FFFFFF"),
    bakeColoredPart(new THREE.PlaneGeometry(0.08, 0.12), [-5.55, 1.18, 1.675], "#0EA5E9"),
  );

  // Parked Spoked Wheelchair at [5.48, 0, 1.65]
  const wx = 5.48;
  const wz = 1.65;
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(0.48, 0.06, 0.46), [wx, 0.5, wz], "#1E293B"),
    bakeColoredPart(new THREE.BoxGeometry(0.46, 0.48, 0.05), [wx, 0.78, wz - 0.22], "#1E293B"),
    ...[-0.25, 0.25].flatMap((sx) => [
      bakeColoredPart(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 6), [wx + sx, 0.72, wz - 0.22], "#CBD5E1"),
      bakeColoredPart(new THREE.BoxGeometry(0.045, 0.04, 0.44), [wx + sx, 0.68, wz + 0.02], "#334155"),
      bakeColoredPart(new THREE.TorusGeometry(0.31, 0.024, 6, 14), [wx + sx + (sx > 0 ? 0.04 : -0.04), 0.34, wz - 0.06], "#0F172A", [0, Math.PI / 2, 0]),
      bakeColoredPart(new THREE.TorusGeometry(0.08, 0.018, 5, 10), [wx + sx, 0.1, wz + 0.28], "#0F172A", [0, Math.PI / 2, 0]),
    ]),
  );

  // Static Wall CCTV Mounts & Overhead Pendant Boom + Matte-White Dome Housings
  [
    { pos: [-5.55, 3.15, -5.3] as [number, number, number], ry: Math.PI * 0.16 },
    { pos: [5.35, 3.15, -5.3] as [number, number, number], ry: -Math.PI * 0.16 },
  ].forEach(({ pos, ry }) => {
    const cx = pos[0] + Math.sin(ry) * 0.24;
    const cz = pos[2] + Math.cos(ry) * 0.24;
    parts.push(
      bakeColoredPart(new THREE.CylinderGeometry(0.11, 0.125, 0.06, 10), pos, "#CBD5E1"),
      bakeColoredPart(new THREE.CylinderGeometry(0.115, 0.135, 0.24, 10), [cx, pos[1] - 0.06, cz], "#F8FAFC", [Math.PI / 2 + 0.46, ry, 0]),
      bakeColoredPart(new THREE.SphereGeometry(0.088, 8, 6), [cx + Math.sin(ry) * 0.11, pos[1] - 0.12, cz + Math.cos(ry) * 0.11], "#0B1220"),
    );
  });
  // Center Overhead Pendant AI Dome Mount & Housing
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(0.09, 0.06, 3.5), [0, 3.46, -3.55], "#CBD5E1"),
    bakeColoredPart(new THREE.CylinderGeometry(0.032, 0.038, 0.44, 8), [0, 3.29, -1.85], "#E2E8F0"),
    bakeColoredPart(new THREE.CylinderGeometry(0.21, 0.15, 0.16, 12), [0, 3.05, -1.85], "#F8FAFC"),
    bakeColoredPart(new THREE.SphereGeometry(0.115, 10, 8), [0, 2.96, -1.85], "#0B1220"),
  );

  // 4 Tandem Bench Steel Beams & Legs + 8 Seat Chrome Armrests & Brackets (folded into 1 static batch!)
  TANDEM_BENCH_CENTERS.forEach(([bx, bz]) => {
    parts.push(bakeColoredPart(new THREE.BoxGeometry(2.95, 0.075, 0.12), [bx, 0.34, bz - 0.02], "#94A3B8"));
    [-1.35, 0, 1.35].forEach((lx) => {
      parts.push(
        bakeColoredPart(new THREE.CylinderGeometry(0.036, 0.044, 0.34, 8), [bx + lx, 0.18, bz - 0.02], "#94A3B8"),
        bakeColoredPart(new THREE.BoxGeometry(0.07, 0.042, 0.68), [bx + lx, 0.025, bz], "#64748B"),
      );
    });
  });
  Object.values(SEAT_COORDS).forEach(([sx, sz]) => {
    parts.push(
      bakeColoredPart(new THREE.BoxGeometry(0.76, 0.045, 0.56), [sx, 0.385, sz + 0.02], "#CBD5E1"),
      bakeColoredPart(new THREE.BoxGeometry(0.045, 0.44, 0.03), [sx - 0.24, 0.66, sz - 0.35], "#CBD5E1", [-0.13, 0, 0]),
      bakeColoredPart(new THREE.BoxGeometry(0.045, 0.44, 0.03), [sx + 0.24, 0.66, sz - 0.35], "#CBD5E1", [-0.13, 0, 0]),
      ...[-0.45, 0.45].flatMap((ax) => [
        bakeColoredPart(new THREE.BoxGeometry(0.06, 0.045, 0.62), [sx + ax, 0.635, sz + 0.02], "#CBD5E1"),
        bakeColoredPart(new THREE.CylinderGeometry(0.022, 0.026, 0.24, 6), [sx + ax, 0.51, sz + 0.26], "#94A3B8", [0.18, 0, 0]),
        bakeColoredPart(new THREE.CylinderGeometry(0.022, 0.026, 0.24, 6), [sx + ax, 0.51, sz - 0.22], "#94A3B8", [-0.14, 0, 0]),
      ]),
    );
  });

  return mergeBaked(parts);
})();

/** Merged 3-Story Sunlit White Hospital Upper Architecture (~60 meshes -> 1 SINGLE DRAW CALL!) */
const SHELL_ARCHITECTURAL_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [];

  // 6 Tall Ground-Floor White Colonnade Pillars + 6 Front Mullions + Transom Bar + Side Mullions
  [-6.46, -4.3, -2.15, 2.15, 4.3, 6.46].forEach((cx) =>
    parts.push(bakeColoredPart(new THREE.BoxGeometry(0.36, 3.82, 0.38), [cx, 1.9, 5.45], "#FFFFFF")),
  );
  [-6.35, -4.2, -2.0, 2.0, 4.2, 6.35].forEach((mx) =>
    parts.push(bakeColoredPart(new THREE.BoxGeometry(0.14, 3.75, 0.16), [mx, 1.9, 5.32], "#E2E8F0")),
  );
  parts.push(bakeColoredPart(new THREE.BoxGeometry(12.9, 0.14, 0.16), [0, 2.72, 5.33], "#CBD5E1"));
  [-6.46, 6.46].forEach((wx) => {
    [-3.4, -1.1, 1.1, 3.4].forEach((mz) =>
      parts.push(bakeColoredPart(new THREE.BoxGeometry(0.14, 2.88, 0.12), [wx, 2.32, -0.15 + mz], "#CBD5E1")),
    );
  });

  // Ground Roof Slab, Parapets, Porte-Cochere Canopy & Support Columns
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(13.6, 0.34, 11.4), [0, 3.85, -0.05], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(13.64, 0.12, 0.06), [0, 3.74, 5.7], "#0284C7"),
    bakeColoredPart(new THREE.BoxGeometry(13.5, 0.42, 0.18), [0, 4.22, 5.56], "#F1F5F9"),
    bakeColoredPart(new THREE.BoxGeometry(0.18, 0.42, 5.6), [-6.7, 4.22, 2.8], "#F1F5F9"),
    bakeColoredPart(new THREE.BoxGeometry(0.18, 0.42, 5.6), [6.7, 4.22, 2.8], "#F1F5F9"),
    bakeColoredPart(new THREE.BoxGeometry(10.4, 0.34, 3.6), [0.4, 3.68, 7.15], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(10.0, 0.05, 3.3), [0.4, 3.47, 7.15], "#DFBA8F"),
    bakeColoredPart(new THREE.BoxGeometry(7.8, 1.16, 0.12), [0.4, 3.74, 9.02], "#0F172A"),
  );
  [-4.2, 5.0].forEach((cx) => {
    parts.push(
      bakeColoredPart(new THREE.CylinderGeometry(0.16, 0.2, 3.55, 8), [cx, 1.75, 8.55], "#FFFFFF"),
      bakeColoredPart(new THREE.CylinderGeometry(0.26, 0.28, 0.5, 8), [cx, 0.25, 8.55], "#94A3B8"),
    );
  });

  // Level 2 & Level 3 Cantilevered White Slabs & Parapet Coping
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(14.8, 0.34, 9.6), [0, 7.45, -0.55], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(14.84, 0.08, 0.06), [0, 7.26, 4.26], "#0284C7"),
    bakeColoredPart(new THREE.BoxGeometry(14.6, 0.36, 9.0), [0, 11.05, -0.85], "#F8FAFC"),
    bakeColoredPart(new THREE.BoxGeometry(14.65, 0.34, 0.22), [0, 11.38, 3.55], "#F1F5F9"),
    bakeColoredPart(new THREE.BoxGeometry(14.65, 0.34, 0.22), [0, 11.38, -5.25], "#F1F5F9"),
  );

  // Elevated Central Atrium Core, Crown Canopy, Signboard Housing, Dimensional Red Cross & Skylight
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(5.2, 8.0, 8.2), [0, 7.95, -0.9], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(5.9, 0.34, 8.9), [0, 12.12, -0.65], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(7.8, 1.12, 0.18), [0, 12.78, 3.52], "#0F172A"),
    bakeColoredPart(new THREE.BoxGeometry(1.5, 1.5, 0.14), [0, 11.1, 3.45], "#FFFFFF"),
    bakeColoredPart(new THREE.BoxGeometry(1.05, 0.32, 0.09), [0, 11.1, 3.57], "#E11D48"),
    bakeColoredPart(new THREE.BoxGeometry(0.32, 1.05, 0.09), [0, 11.1, 3.57], "#E11D48"),
    bakeColoredPart(new THREE.BoxGeometry(3.6, 0.42, 4.2), [0, 12.48, -1.7], "#BAE6FD"),
  );

  // Open Exterior Side Steel Staircase on Right Wing (x = +7.35)
  [-1.5, 1.5].forEach((sz) =>
    parts.push(bakeColoredPart(new THREE.BoxGeometry(0.1, 10.8, 0.1), [7.8, 5.4, -1.6 + sz], "#94A3B8")),
  );
  [3.85, 7.45].forEach((ly) => {
    parts.push(
      bakeColoredPart(new THREE.BoxGeometry(0.95, 0.12, 3.2), [7.5, ly, -1.6], "#CBD5E1"),
      bakeColoredPart(new THREE.BoxGeometry(0.75, 0.12, 4.7), [7.55, ly - 1.8, -1.6], "#94A3B8", [0.78, 0, 0]),
    );
  });

  // Rooftop HVAC Mechanical Penthouse, Solar Array, Terrace Green Planter & Helipad Deck
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(3.4, 0.95, 2.4), [-4.5, 11.68, -2.0], "#CBD5E1"),
    ...[3.4, 4.8, 6.2].map((sx) =>
      bakeColoredPart(new THREE.BoxGeometry(1.15, 0.06, 2.2), [sx, 11.38, -1.8], "#1E3A5F", [0.32, 0, 0]),
    ),
    bakeColoredPart(new THREE.BoxGeometry(3.8, 0.24, 1.4), [-4.6, 4.06, 4.2], "#E2E8F0"),
    bakeColoredPart(new THREE.BoxGeometry(3.5, 0.08, 1.15), [-4.6, 4.21, 4.2], "#86C694"),
    ...[-1.1, 0, 1.1].map((gx) =>
      bakeColoredPart(new THREE.IcosahedronGeometry(0.34, 0), [-4.6 + gx, 4.41, 4.2], "#4D9A6A"),
    ),
    bakeColoredPart(new THREE.CylinderGeometry(1.65, 1.72, 0.12, 16), [4.7, 11.24, 1.3], "#64748B"),
  );

  // Champagne-Sandstone Upper Wings + 24 Vertical Cedar Architectural Fins (folded into 1 shell draw call!)
  parts.push(
    bakeColoredPart(new THREE.BoxGeometry(4.4, 3.25, 8.6), [-4.7, 5.7, -0.8], "#ECE2D0"),
    bakeColoredPart(new THREE.BoxGeometry(4.4, 3.25, 8.2), [-4.7, 9.28, -1.0], "#ECE2D0"),
    bakeColoredPart(new THREE.BoxGeometry(4.4, 3.25, 8.6), [4.7, 5.7, -0.8], "#ECE2D0"),
    bakeColoredPart(new THREE.BoxGeometry(4.4, 3.25, 8.2), [4.7, 9.28, -1.0], "#ECE2D0"),
  );
  const wingXs = [-6.0, -5.5, -5.0, -4.5, -4.0, -3.5, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];
  for (const fy of [5.85, 9.45]) {
    for (const fx of wingXs) {
      parts.push(bakeColoredPart(new THREE.BoxGeometry(0.09, 2.75, 0.24), [fx, fy, 4.05], "#DFBA8F"));
    }
  }

  return mergeBaked(parts);
})();

/** Merged Interior Clinical Screens, Plaques & Zone Floor Decals (7 meshes -> 1 SINGLE ATLAS DRAW CALL!) */
const INTERIOR_SIGNAGE_ATLAS_GEO = (() => {
  const { x: fx, z: fz, height: fh } = FRONTDESK_STATION;
  const A: [number, number] = [512, 512];
  return mergeBaked([
    bakeAtlasPlane(3.72, 1.86, [-3.3, 2.35, -5.21], undefined, [0, 0, 256, 128], A),
    bakeAtlasPlane(2.02, 1.02, [0.1, 2.25, -5.17], undefined, [256, 0, 256, 128], A),
    bakeAtlasPlane(DOCTOR_DOOR.width + 0.42, 0.42, [DOCTOR_DOOR.x, DOCTOR_DOOR.height + 0.38, DOCTOR_DOOR.z + 0.26], undefined, [0, 128, 512, 96], A),
    bakeAtlasPlane(0.62, 0.34, [fx - 0.6, fh + 0.24, fz - 0.055], [0.2, 0.16, 0], [0, 224, 256, 144], A),
    bakeAtlasPlane(0.62, 0.34, [fx + 0.56, fh + 0.24, fz - 0.055], [0.2, -0.16, 0], [256, 224, 256, 144], A),
    bakeAtlasPlane(2.55, 0.42, [-2.98, 0.022, 2.96], [-Math.PI / 2, 0, 0], [0, 368, 512, 72], A),
    bakeAtlasPlane(2.55, 0.42, [2.98, 0.022, 2.96], [-Math.PI / 2, 0, 0], [0, 440, 512, 72], A),
  ]);
})();

/** Merged Exterior Hospital Signboards + Rooftop Helipad (3 meshes -> 1 SINGLE ATLAS DRAW CALL!) */
const EXTERIOR_SIGNAGE_ATLAS_GEO = (() => {
  const A: [number, number] = [512, 512];
  return mergeBaked([
    bakeAtlasPlane(7.56, 1.06, [0.4, 3.74, 9.14], undefined, [0, 0, 512, 96], A),
    bakeAtlasPlane(7.5, 1.0, [0, 12.78, 3.66], undefined, [0, 96, 512, 96], A),
    bakeAtlasPlane(3.1, 3.1, [4.7, 11.32, 1.3], [-Math.PI / 2, 0, 0], [128, 224, 256, 256], A),
  ]);
})();

/** Merged Sky-Blue Reflective Curtain-Wall Windows (9 planes -> 1 draw call) */
const SHELL_UPPER_WINDOWS_GEO = mergeBaked([
  bakeTexturedPart(new THREE.PlaneGeometry(4.6, 7.1), [0, 7.85, 3.26]),
  ...[-4.7, 4.7].flatMap((wx, wIdx) =>
    [5.75, 9.32].flatMap((wy, fIdx) => [
      bakeTexturedPart(new THREE.PlaneGeometry(3.7, 2.15), [wx, wy, fIdx === 0 ? 3.55 : 3.15]),
      bakeTexturedPart(
        new THREE.PlaneGeometry(6.8, 2.15),
        [wx + (wIdx === 0 ? -2.25 : 2.25), wy, fIdx === 0 ? -0.8 : -1.0],
        [0, wIdx === 0 ? -Math.PI / 2 : Math.PI / 2, 0],
      ),
    ]),
  ),
]);

/** Merged Front Panoramic Glass + Transom + Side Curtain Glass (dissolves cleanly on scroll threshold!) */
const SHELL_FRONT_GLASS_GEO = mergeBaked([
  bakeTexturedPart(new THREE.BoxGeometry(4.4, 3.6, 0.08), [-4.2, 1.9, 5.28]),
  bakeTexturedPart(new THREE.BoxGeometry(4.4, 3.6, 0.08), [4.2, 1.9, 5.28]),
  bakeTexturedPart(new THREE.BoxGeometry(3.9, 1.0, 0.08), [0, 3.2, 5.28]),
  bakeTexturedPart(new THREE.BoxGeometry(0.08, 2.86, 10.6), [-6.46, 2.32, -0.15]),
  bakeTexturedPart(new THREE.BoxGeometry(0.08, 2.86, 10.6), [6.46, 2.32, -0.15]),
]);

/* -------------------------------------------------------------------------- */
/* Procedural Architectural Signage & Glass Textures (capped <= 512px)        */
/* -------------------------------------------------------------------------- */

function createUpperWingGlassTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const w = 256;
  const h = 128;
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

  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  for (let i = -1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, h);
    ctx.lineTo(i * 64 + 24, h);
    ctx.lineTo(i * 64 + 72, 0);
    ctx.lineTo(i * 64 + 48, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#E2E8F0";
  for (let x = 0; x <= w; x += 32) ctx.fillRect(x - 1.5, 0, 3, h);
  ctx.fillRect(0, h * 0.68, w, 3);
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintBanner(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  title: string,
  subtitle: string,
  bg = "#0F172A",
  accent = "#0284C7",
) {
  ctx.fillStyle = bg;
  ctx.fillRect(ox, oy, w, h);
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(ox + 14, oy + 18, 56, 56);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(ox + 36, oy + 27, 13, 38);
  ctx.fillRect(ox + 23, oy + 40, 38, 13);
  ctx.fillStyle = accent;
  ctx.fillRect(ox, oy + h - 7, w, 7);

  const textX = ox + 84;
  const maxTextW = w - 102;
  let titleSize = 28;
  ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(title).width > maxTextW && titleSize > 16) {
    titleSize -= 1;
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(title, textX, oy + 49, maxTextW);

  ctx.font = "700 13px ui-monospace, monospace";
  ctx.fillStyle = "#BAE6FD";
  ctx.fillText(subtitle, textX + 1, oy + 71, maxTextW);
}

/** Packs ALL 7 interior clinical screens, banners & zone decals into ONE 512x512 atlas! */
function createInteriorSignageAtlas(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  // 1. [0, 0, 256, 128] Reception Wall Banner
  ctx.fillStyle = "#DFBA8F";
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(18, 23, 220, 72);
  ctx.fillStyle = "#0284C7";
  ctx.fillRect(18, 91, 220, 4);
  ctx.fillStyle = "#E11D48";
  ctx.fillRect(31, 41, 27, 27);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(41, 46, 6, 17);
  ctx.fillRect(36, 51, 17, 6);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 16px system-ui, sans-serif";
  ctx.fillText("FRONTDESK TRIAGE", 68, 54);
  ctx.fillStyle = "#7DD3FC";
  ctx.font = "700 9px ui-monospace, monospace";
  ctx.fillText("WATCHGUARD · 24/7 NURSE STATION", 68, 71);

  // 2. [256, 0, 256, 128] Digital Queue Board
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(256, 0, 256, 128);
  ctx.fillStyle = "#0284C7";
  ctx.fillRect(256, 0, 256, 23);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.fillText("NOW SERVING · WATCHGUARD QUEUE", 265, 15);
  [
    { bay: "ZONE A", label: "CARDIOLOGY", color: "#38BDF8", val: "A1–A4" },
    { bay: "ZONE B", label: "OBSERVATION", color: "#A78BFA", val: "B1–B4" },
    { bay: "ER BAY", label: "DOCTOR READY", color: "#34D399", val: "OPEN" },
  ].forEach((r, i) => {
    const y = 36 + i * 28;
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(265, y, 238, 22);
    ctx.fillStyle = r.color;
    ctx.fillRect(265, y, 4, 22);
    ctx.font = "700 9px ui-monospace, monospace";
    ctx.fillText(r.bay, 275, y + 14);
    ctx.fillStyle = "#CBD5E1";
    ctx.fillText(r.label, 328, y + 14);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "right";
    ctx.fillText(r.val, 496, y + 14);
    ctx.textAlign = "left";
  });

  // 3. [0, 128, 512, 96] Emergency Doctor Bay Door Banner
  paintBanner(ctx, 0, 128, 512, 96, "EMERGENCY · DOCTOR BAY", "PRIORITY RAPID ESCALATION", "#9F1239", "#FB7185");

  // 4. [0, 224, 256, 144] Frontdesk Left ECG Monitor
  ctx.fillStyle = "#0B1220";
  ctx.fillRect(0, 224, 256, 144);
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 224, 256, 24);
  ctx.fillStyle = "#38BDF8";
  ctx.font = "700 10px ui-monospace, monospace";
  ctx.fillText("WATCHGUARD · ECG TELEMETRY", 10, 240);
  ctx.strokeStyle = "#10B981";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 10; x < 246; x += 6) {
    const ph = ((x - 10) % 48) / 48;
    let dy = 0;
    if (ph > 0.35 && ph < 0.42) dy = -26;
    else if (ph >= 0.42 && ph < 0.48) dy = 14;
    else if (ph >= 0.56 && ph < 0.68) dy = -8;
    const py = 298 + dy;
    if (x === 10) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }
  ctx.stroke();

  // 5. [256, 224, 256, 144] Frontdesk Right 8-Seat Telemetry Grid
  ctx.fillStyle = "#0B1220";
  ctx.fillRect(256, 224, 256, 144);
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(256, 224, 256, 24);
  ctx.fillStyle = "#38BDF8";
  ctx.font = "700 10px ui-monospace, monospace";
  ctx.fillText("LIVE 8-SEAT AI MONITOR", 266, 240);
  const cols = ["#10B981", "#F59E0B", "#EA580C", "#E11D48", "#10B981", "#10B981", "#10B981", "#10B981"];
  cols.forEach((c, idx) => {
    const rx = 266 + (idx % 4) * 58;
    const ry = 258 + Math.floor(idx / 4) * 48;
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(rx, ry, 52, 40);
    ctx.fillStyle = c;
    ctx.fillRect(rx, ry, 52, 6);
  });

  // 6-7. [0, 368, 512, 72] & [0, 440, 512, 72] Floor Zone Decals
  const paintDecal = (oy: number, text: string, accent: string, bg: string) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, oy, 512, 72);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, oy + 4, 504, 64);
    ctx.fillStyle = accent;
    ctx.font = "800 22px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, oy + 36);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  };
  paintDecal(368, "ZONE A · CARDIOLOGY PRIORITY", "#0284C7", "#EFF6FF");
  paintDecal(440, "ZONE B · GENERAL OBSERVATION", "#7C3AED", "#F5F3FF");

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Packs Exterior Canopy Sign + Tower Sign + Rooftop Helipad into ONE 512x512 atlas! */
function createExteriorSignageAtlas(): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.clearRect(0, 0, 512, 512);
  paintBanner(ctx, 0, 0, 512, 96, "EMERGENCY & TRIAGE", "WATCHGUARD AI PATIENT-SAFETY ENTRANCE", "#0F172A", "#E11D48");
  paintBanner(ctx, 0, 96, 512, 96, "WATCHGUARD HOSPITAL", "SMART MEDICAL CENTER · EDGE AI TRIAGE", "#0F172A", "#0284C7");

  // Circular Helipad inside [128, 224, 256, 256] (center: 256, 352, radius: 120)
  ctx.beginPath();
  ctx.arc(256, 352, 120, 0, Math.PI * 2);
  ctx.fillStyle = "#475569";
  ctx.fill();
  ctx.strokeStyle = "#FACC15";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 352, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(216, 298, 20, 108);
  ctx.fillRect(276, 298, 20, 108);
  ctx.fillRect(216, 342, 80, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* -------------------------------------------------------------------------- */
/* Batched 3-Story Cutaway Hospital Shell (10 draw calls total!)              */
/* -------------------------------------------------------------------------- */

const CutawayHospitalUpperShell = memo(function CutawayHospitalUpperShell({
  open,
  scrollProgressRef,
  glassTex,
  exteriorAtlasTex,
}: {
  open: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
  glassTex?: THREE.CanvasTexture;
  exteriorAtlasTex?: THREE.CanvasTexture;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const leftDoorRef = useRef<THREE.Group>(null);
  const rightDoorRef = useRef<THREE.Group>(null);
  const leftDoorGlassMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rightDoorGlassMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const frontGlassMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const shellMatsRef = useRef<{ mat: THREE.Material; baseOpacity: number }[]>([]);
  const opacityRef = useRef(open ? 0 : 1);
  const lastAppliedOpRef = useRef(open ? 0 : 1);
  const settledRef = useRef(false);
  const wasScrollActiveRef = useRef(false);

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
    shellMatsRef.current = list;
    grp.position.y = open ? 9.5 : 0;
    opacityRef.current = open ? 0 : 1;
    lastAppliedOpRef.current = opacityRef.current;
    grp.visible = !open;
    settledRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    settledRef.current = false;
  }, [open]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const sp = scrollProgressRef ? scrollProgressRef.current : 0;
    const scrollActive = sp > 0.001;

    if (scrollActive) {
      wasScrollActiveRef.current = true;
      settledRef.current = false;
      const dt = Math.min(delta, 0.05);
      grp.visible = true;
      if (Math.abs(grp.position.y) > 0.005) {
        grp.position.y = THREE.MathUtils.damp(grp.position.y, 0, 8.0, dt);
      } else {
        grp.position.y = 0;
      }

      if (Math.abs(opacityRef.current - 1) > 0.005) {
        opacityRef.current = THREE.MathUtils.damp(opacityRef.current, 1, 8.0, dt);
      } else {
        opacityRef.current = 1;
      }

      // Update shell material opacity ONLY when opacityRef actually changed (zero per-frame loop!)
      if (Math.abs(opacityRef.current - lastAppliedOpRef.current) > 0.002) {
        lastAppliedOpRef.current = opacityRef.current;
        const mats = shellMatsRef.current;
        for (let i = 0; i < mats.length; i++) {
          const { mat, baseOpacity } = mats[i];
          const nextOp = baseOpacity * opacityRef.current;
          mat.opacity = nextOp;
          mat.transparent = nextOp < 0.99 || baseOpacity < 1;
          mat.depthWrite = nextOp >= 0.98;
        }
      }

      // Deterministic sliding entrance doors + front panoramic glass dissolve
      const doorOpen = smoothstep01(0.16, 0.26, sp);
      if (leftDoorRef.current) leftDoorRef.current.position.x = -0.95 - doorOpen * 1.55;
      if (rightDoorRef.current) rightDoorRef.current.position.x = 0.95 + doorOpen * 1.55;

      const glassKeep = 1 - smoothstep01(0.17, 0.26, sp);
      const applyGlass = (mat: THREE.MeshStandardMaterial | null, baseOp: number) => {
        if (!mat) return;
        const op = baseOp * glassKeep * opacityRef.current;
        mat.opacity = op;
        mat.transparent = true;
        mat.depthWrite = false;
        mat.visible = op > 0.01;
      };
      applyGlass(leftDoorGlassMatRef.current, 0.62);
      applyGlass(rightDoorGlassMatRef.current, 0.62);
      applyGlass(frontGlassMatRef.current, 0.5);
      return;
    }

    if (wasScrollActiveRef.current) {
      wasScrollActiveRef.current = false;
      settledRef.current = false;
      if (leftDoorRef.current) leftDoorRef.current.position.x = -0.95;
      if (rightDoorRef.current) rightDoorRef.current.position.x = 0.95;
      [
        [leftDoorGlassMatRef.current, 0.62],
        [rightDoorGlassMatRef.current, 0.62],
        [frontGlassMatRef.current, 0.5],
      ].forEach(([m, op]) => {
        const mat = m as THREE.MeshStandardMaterial | null;
        if (!mat) return;
        mat.visible = true;
        mat.opacity = op as number;
        mat.transparent = true;
      });
    }

    if (settledRef.current) return;

    const dt = Math.min(delta, 0.05);
    const targetY = open ? 9.5 : 0;
    const targetOpacity = open ? 0 : 1;

    grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 5.0, dt);
    opacityRef.current = THREE.MathUtils.damp(opacityRef.current, targetOpacity, 5.8, dt);

    if (Math.abs(grp.position.y - targetY) < 0.01 && Math.abs(opacityRef.current - targetOpacity) < 0.005) {
      grp.position.y = targetY;
      opacityRef.current = targetOpacity;
      settledRef.current = true;
    }

    grp.visible = opacityRef.current > 0.02;
    lastAppliedOpRef.current = opacityRef.current;
    const mats = shellMatsRef.current;
    for (let i = 0; i < mats.length; i++) {
      const { mat, baseOpacity } = mats[i];
      const nextOp = baseOpacity * opacityRef.current;
      mat.opacity = nextOp;
      mat.transparent = nextOp < 0.99 || baseOpacity < 1;
    }
  });

  return (
    <group ref={groupRef}>
      {/* 1. Entire Merged 3-Story White Architecture, Sandstone Wings, 24 Cedar Fins, Colonnade, Staircase, Atrium & Red Cross */}
      <mesh geometry={SHELL_ARCHITECTURAL_GEO} castShadow receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>

      {/* 2. Sky-Blue Mullioned Reflective Curtain-Wall Windows */}
      <mesh geometry={SHELL_UPPER_WINDOWS_GEO}>
        <meshStandardMaterial map={glassTex} roughness={0.18} metalness={0.28} polygonOffset polygonOffsetFactor={-1} />
      </mesh>

      {/* 3. Front Dissolving Panoramic Lobby Glass + Transom + Side Curtain Glass */}
      <mesh geometry={SHELL_FRONT_GLASS_GEO}>
        <meshStandardMaterial
          ref={frontGlassMatRef}
          color="#BAE6FD"
          roughness={0.14}
          metalness={0.2}
          transparent
          opacity={0.5}
          userData={{ baseOpacity: 0.5 }}
        />
      </mesh>

      {/* 4-5. Automatic Sliding Glass Entrance Doors */}
      <group ref={leftDoorRef} position={[-0.95, 1.35, 5.32]}>
        <mesh>
          <boxGeometry args={[1.75, 2.65, 0.07]} />
          <meshStandardMaterial
            ref={leftDoorGlassMatRef}
            color="#E0F2FE"
            roughness={0.12}
            metalness={0.15}
            transparent
            opacity={0.62}
            userData={{ baseOpacity: 0.62 }}
          />
        </mesh>
      </group>
      <group ref={rightDoorRef} position={[0.95, 1.35, 5.32]}>
        <mesh>
          <boxGeometry args={[1.75, 2.65, 0.07]} />
          <meshStandardMaterial
            ref={rightDoorGlassMatRef}
            color="#E0F2FE"
            roughness={0.12}
            metalness={0.15}
            transparent
            opacity={0.62}
            userData={{ baseOpacity: 0.62 }}
          />
        </mesh>
      </group>

      {/* 6. Merged Facade Signboards + Rooftop Helipad (3 -> 1 Atlas Draw Call!) */}
      <mesh geometry={EXTERIOR_SIGNAGE_ATLAS_GEO}>
        <meshBasicMaterial map={exteriorAtlasTex} alphaTest={0.25} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Unified Smart CCTV Volumetric Cones (1 useFrame, 3 cones)                  */
/* -------------------------------------------------------------------------- */

function SmartCctvCones({
  emphasized = false,
  alertRed = false,
  scrollProgressRef,
}: {
  emphasized?: boolean;
  alertRed?: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const tintHex = alertRed ? "#FF3B5C" : "#00E5FF";

  useFrame((state) => {
    const mat = matRef.current;
    if (!mat) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (alertRed ? 6.5 : 2.6));
    const sp = scrollProgressRef ? scrollProgressRef.current : 0;
    const aiReveal = sp > 0.001 ? smoothstep01(0.24, 0.32, sp) : 1;
    const baseOp = alertRed ? 0.14 : emphasized ? 0.14 : 0.05;
    const op = (baseOp + pulse * 0.02) * aiReveal;
    mat.opacity = op;
    mat.visible = op > 0.005;
  });

  const mergedCones = useMemo(
    () =>
      mergeBaked([
        bakeTexturedPart(new THREE.ConeGeometry(2.1, 4.9, 12, 1, true), [-4.45, 2.0, -3.15], [-Math.PI / 2 + 0.46, Math.PI * 0.16, 0]),
        bakeTexturedPart(new THREE.ConeGeometry(2.1, 4.9, 12, 1, true), [4.25, 2.0, -3.15], [-Math.PI / 2 + 0.46, -Math.PI * 0.16, 0]),
        bakeTexturedPart(new THREE.ConeGeometry(2.55, 3.1, 14, 1, true), [0, 1.53, -1.05], [-0.45, 0, 0]),
      ]),
    [],
  );

  useEffect(() => () => mergedCones.dispose(), [mergedCones]);

  return (
    <mesh geometry={mergedCones}>
      <meshBasicMaterial
        ref={matRef}
        color={tintHex}
        transparent
        opacity={0.06}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/* Instanced Bench Shadows & 8 Ergonomic Seats (3 draw calls total!)          */
/* -------------------------------------------------------------------------- */

function TandemBenchShadows({ contactShadowTex }: { contactShadowTex?: THREE.CanvasTexture }) {
  const shadowRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    TANDEM_BENCH_CENTERS.forEach(([bx, bz], i) => {
      if (shadowRef.current) {
        dummy.position.set(bx, 0.008, bz + 0.05);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(3.75, 1.38, 1);
        dummy.updateMatrix();
        shadowRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={shadowRef} args={[undefined, undefined, TANDEM_BENCH_CENTERS.length]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.8} />
    </instancedMesh>
  );
}

const SeatRowMeshes = memo(function SeatRowMeshes({ fabricTex }: { fabricTex?: THREE.CanvasTexture }) {
  const seats = useWardStore((s) => s.seats);
  const fabricRef = useRef<THREE.InstancedMesh>(null);
  const statusRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    Object.entries(SEAT_COORDS).forEach(([, [x, z]], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fabricRef.current?.setMatrixAt(i, dummy.matrix);
      statusRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (fabricRef.current) fabricRef.current.instanceMatrix.needsUpdate = true;
    if (statusRef.current) statusRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useEffect(() => {
    if (!statusRef.current) return;
    Object.keys(SEAT_COORDS).forEach((id, i) => {
      const seat = seats.find((s) => s.id === id);
      const hex = seat ? getStatusMeta(seat.status).hex : "#10B981";
      statusRef.current!.setColorAt(i, color.set(hex));
    });
    if (statusRef.current.instanceColor) statusRef.current.instanceColor.needsUpdate = true;
  }, [seats, color]);

  return (
    <group>
      <instancedMesh ref={fabricRef} args={[BENCH_AND_SEAT_MERGED.seatFabric, undefined, 8]} receiveShadow>
        <meshLambertMaterial map={fabricTex} color="#EAF2FB" />
      </instancedMesh>
      <instancedMesh ref={statusRef} args={[BENCH_AND_SEAT_MERGED.seatStatusBars, undefined, 8]}>
        <meshBasicMaterial color="#FFFFFF" />
      </instancedMesh>
    </group>
  );
});

function WaitingRoomInterior({
  roofOpen,
  emphasizeCameras = false,
  alertActive = false,
  scrollProgressRef,
}: {
  roofOpen: boolean;
  emphasizeCameras?: boolean;
  alertActive?: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
}) {
  const textures = useMemo(
    () => ({
      floor: createClinicalTerrazzoTexture(9, 7),
      contactShadow: createContactShadowTexture(),
      oakWood: createOakWoodTexture(2, 1),
      marble: createMarbleCounterTexture(),
      seatFabric: createSeatFabricTexture(),
      glass: createUpperWingGlassTexture(),
      interiorAtlas: createInteriorSignageAtlas(),
      exteriorAtlas: createExteriorSignageAtlas(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(textures).forEach((t) => t?.dispose());
    };
  }, [textures]);

  const { x: fx, z: fz, width: fw, depth: fd, height: fh } = FRONTDESK_STATION;

  return (
    <group>
      {/* 1. Main Terrazzo Hospital Floor */}
      <mesh position={[0, 0, -0.15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13.0, 10.8]} />
        <meshStandardMaterial map={textures.floor} color="#FFFFFF" roughness={0.42} metalness={0.08} />
      </mesh>

      {/* 2. Entire Merged Static Interior (Walls, Bench Steel, Seat Chrome, ER Door, Crash Cart, Wheelchair, Planters & Camera Mounts) */}
      <mesh geometry={INTERIOR_STATIC_BATCH_GEO} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>

      {/* 3. Frontdesk Curved Marble Counter */}
      <mesh geometry={FRONTDESK_MARBLE_GEO} castShadow receiveShadow>
        <meshStandardMaterial map={textures.marble} color="#FFFFFF" roughness={0.26} metalness={0.1} />
      </mesh>

      {/* 4. Warm Oak Frontdesk Apron + Back Reception Accent Wall */}
      <mesh geometry={INTERIOR_OAK_GEO}>
        <meshLambertMaterial map={textures.oakWood} color="#FFFFFF" />
      </mesh>

      {/* 5. Frontdesk Glass Sneeze Guard */}
      <mesh position={[fx, fh + 0.34, fz + fd / 2 - 0.01]}>
        <boxGeometry args={[fw - 0.14, 0.56, 0.022]} />
        <meshStandardMaterial color="#E0F2FE" transparent opacity={0.32} roughness={0.1} metalness={0.18} />
      </mesh>

      {/* 6. Merged Clinical Screens, Plaques & Zone Floor Decals (7 -> 1 SINGLE ATLAS DRAW CALL!) */}
      <mesh geometry={INTERIOR_SIGNAGE_ATLAS_GEO}>
        <meshBasicMaterial map={textures.interiorAtlas} polygonOffset polygonOffsetFactor={-2} />
      </mesh>

      {/* 7. Merged Volumetric AI Scanning Frustum Cones (1 single draw call!) */}
      <SmartCctvCones emphasized={emphasizeCameras} alertRed={alertActive} scrollProgressRef={scrollProgressRef} />

      {/* 8-10. Instanced Bench Shadows + 8 Ergonomic Seat Cushions & Status Bars */}
      <TandemBenchShadows contactShadowTex={textures.contactShadow} />
      <SeatRowMeshes fabricTex={textures.seatFabric} />

      {/* 11-16. Batched 3-Story Cutaway Hospital Exterior Shell (6 draw calls when closed, 0 when cutaway!) */}
      <CutawayHospitalUpperShell
        open={roofOpen}
        scrollProgressRef={scrollProgressRef}
        glassTex={textures.glass}
        exteriorAtlasTex={textures.exteriorAtlas}
      />
    </group>
  );
}

export default memo(WaitingRoomInterior);
