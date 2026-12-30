"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS, nurseRoute } from "./WaitingRoomInterior";
import type { HeroDemoPhase } from "./WardCharacters";
import type { SeatState } from "@/lib/types";

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/* -------------------------------------------------------------------------- */
/* Cached Offscreen 256x64 Canvas Sprite Factory (ZERO DOM Overlays in 3D!)   */
/* Redraws ONLY when a seat's text/status string changes.                     */
/* -------------------------------------------------------------------------- */

const spriteTexCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateLabelTexture(
  key: string,
  text: string,
  accentHex: string,
  bgHex: string,
  textHex: string,
  borderHex: string,
): THREE.CanvasTexture | undefined {
  if (typeof document === "undefined") return undefined;
  const cached = spriteTexCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  ctx.scale(2, 2);
  ctx.clearRect(0, 0, w, h);

  // Crisp rounded hardware pill backing
  const r = 16;
  const pad = 4;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(w - pad - r, pad);
  ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
  ctx.lineTo(w - pad, h - pad - r);
  ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
  ctx.lineTo(pad + r, h - pad);
  ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  // Status indicator dot
  ctx.beginPath();
  ctx.arc(24, h / 2, 6, 0, Math.PI * 2);
  ctx.fillStyle = accentHex;
  ctx.fill();

  // Crisp monospace clinical label (auto-scaled to fit 256px cleanly)
  let fontSize = 18;
  const maxW = w - 52;
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  while (ctx.measureText(text).width > maxW && fontSize > 11) {
    fontSize -= 1;
    ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  }
  ctx.fillStyle = textHex;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 38, h / 2 + 1, maxW);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 2;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  // Guard cache size cleanly
  if (spriteTexCache.size > 64) {
    const firstKey = spriteTexCache.keys().next().value;
    if (firstKey) {
      spriteTexCache.get(firstKey)?.dispose();
      spriteTexCache.delete(firstKey);
    }
  }
  spriteTexCache.set(key, tex);
  return tex;
}

/** Pure WebGL Billboard Label Sprite (zero DOM nodes, zero per-frame layout work) */
const BillboardLabelSprite = memo(function BillboardLabelSprite({
  position,
  text,
  accentHex,
  bgHex = "rgba(255, 255, 255, 0.96)",
  textHex = "#0F172A",
  borderHex = "#CBD5E1",
  scale = [1.55, 0.39, 1],
}: {
  position: [number, number, number];
  text: string;
  accentHex: string;
  bgHex?: string;
  textHex?: string;
  borderHex?: string;
  scale?: [number, number, number];
}) {
  const cacheKey = `${text}|${accentHex}|${bgHex}|${textHex}|${borderHex}`;
  const texture = useMemo(
    () => getOrCreateLabelTexture(cacheKey, text, accentHex, bgHex, textHex, borderHex),
    [cacheKey, text, accentHex, bgHex, textHex, borderHex],
  );

  if (!texture) return null;

  return (
    <sprite position={position} scale={scale}>
      <spriteMaterial map={texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </sprite>
  );
});

/** Expanding clinical pulse ring above Frontdesk Console whenever a nurse is dispatched. */
function FrontdeskDispatchPulseRing() {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const progressRef = useRef(-1);

  useEffect(() => {
    let prevCount = useWardStore.getState().dispatches.length;
    return useWardStore.subscribe((state) => {
      if (state.dispatches.length > prevCount) {
        progressRef.current = 0;
      }
      prevCount = state.dispatches.length;
    });
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    if (progressRef.current < 0) {
      mesh.visible = false;
      return;
    }
    progressRef.current += Math.min(delta, 0.05);
    if (progressRef.current >= 1.0) {
      progressRef.current = -1;
      mesh.visible = false;
      return;
    }
    const p = progressRef.current;
    const scale = THREE.MathUtils.lerp(0.2, 1.35, 1 - Math.pow(1 - p, 2));
    mesh.visible = true;
    mesh.scale.set(scale, scale, 1);
    mat.opacity = 0.75 * (1 - p);
  });

  return (
    <mesh
      ref={meshRef}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[FRONTDESK_STATION.x, FRONTDESK_STATION.height + 0.16, FRONTDESK_STATION.z]}
    >
      <ringGeometry args={[0.38, 0.52, 20]} />
      <meshBasicMaterial
        ref={matRef}
        color="#0284C7"
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Animated glowing floor pathway from Seat A4 -> Frontdesk -> Doctor/ER Bay */
function IlluminatedDispatchPathway({ active }: { active: boolean }) {
  const pathPoints = useMemo<[number, number, number][]>(() => {
    return nurseRoute("A4").points;
  }, []);

  if (!active) return null;

  return (
    <group>
      <Line points={pathPoints} color="#E11D48" lineWidth={3.5} transparent opacity={0.92} />
      <mesh position={[DOCTOR_DOOR.x, 0.03, DOCTOR_DOOR.z + 0.65]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.78, 20]} />
        <meshBasicMaterial
          color="#E11D48"
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

// Shared unit geometries for seat halos (eliminates duplicate Ring/Circle geometries)
const HALO_GEOS = {
  floorRing: new THREE.RingGeometry(0.58, 0.74, 24),
  shockRing: new THREE.RingGeometry(0.76, 0.94, 24),
};

/**
 * Pure WebGL 3D Overlays + Cached THREE.Sprite Billboard Labels.
 * ZERO @react-three/drei <Html>, ZERO DOM projection loops, ZERO per-frame DOM mutations!
 */
export default function NeonTelemetryOverlays({
  roofOpen,
  showLabels = true,
  selectedSeatId = null,
  heroDemoPhase = null,
  minimalMode = false,
  station,
  scrollInside = false,
  scrollProgressRef,
}: {
  roofOpen: boolean;
  showLabels?: boolean;
  selectedSeatId?: string | null;
  heroDemoPhase?: HeroDemoPhase;
  minimalMode?: boolean;
  station?: number;
  scrollInside?: boolean;
  scrollProgressRef?: React.MutableRefObject<number>;
}) {
  const seats = useWardStore((s) => s.seats);
  const floorHaloRef = useRef<THREE.InstancedMesh>(null);
  const bracketRef = useRef<THREE.InstancedMesh>(null);
  const bracketMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const aiOverlayGroupRef = useRef<THREE.Group>(null);
  const a4ShockRef = useRef<THREE.Mesh>(null);
  const a4ShockMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const maxSegments = 8 * 8;

  // Reversible AI Overlay reveal + single pulsing A4 Code Blue shockwave (1 unified useFrame!)
  useFrame((state) => {
    const sp = scrollProgressRef ? scrollProgressRef.current : 0;
    const reveal = sp > 0.001 ? smoothstep01(0.25, 0.32, sp) : 1;
    if (aiOverlayGroupRef.current) {
      aiOverlayGroupRef.current.visible = reveal > 0.01 && !minimalMode;
      aiOverlayGroupRef.current.scale.setScalar(0.88 + reveal * 0.12);
    }
    if (bracketMatRef.current) {
      bracketMatRef.current.opacity = reveal;
      bracketMatRef.current.transparent = reveal < 0.99;
      bracketMatRef.current.visible = reveal > 0.01;
    }
    if (a4ShockRef.current && a4ShockMatRef.current && reveal > 0.01) {
      const wave = (state.clock.elapsedTime * 0.95) % 1;
      const sc = 0.85 + wave * 1.15;
      a4ShockRef.current.scale.set(sc, sc, 1);
      a4ShockMatRef.current.opacity = (1 - wave) * 0.82 * reveal;
    }
  });

  // Update 1 single InstancedMesh for ALL 8 floor halos + 1 InstancedMesh for ALL 64 corner brackets
  useEffect(() => {
    if (!bracketRef.current) return;
    const halfW = 0.64;
    const halfD = 0.62;
    const armLen = 0.22;
    const barThick = 0.03;
    const y = 0.014;
    let idx = 0;
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];

    seats.slice(0, 8).forEach((seat, sIdx) => {
      const coords = SEAT_COORDS[seat.id];
      if (!coords) return;
      const effectiveStatus =
        seat.id === "A4" && heroDemoPhase
          ? heroDemoPhase === "calm"
            ? "SAFE"
            : "CRITICAL_FAINT"
          : seat.status;
      const isPhoneGuard = seat.postureContext === "LOOKING_DOWN_PHONE" && effectiveStatus === "SAFE";
      const hex = isPhoneGuard ? "#10B981" : getStatusMeta(effectiveStatus).hex;
      scratchColor.set(hex);

      if (floorHaloRef.current) {
        dummy.position.set(coords[0], 0.032, coords[1]);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floorHaloRef.current.setMatrixAt(sIdx, dummy.matrix);
        floorHaloRef.current.setColorAt(sIdx, scratchColor);
      }

      for (const [sx, sz] of corners) {
        const cx = coords[0] + sx * halfW;
        const cz = coords[1] + sz * halfD;
        dummy.position.set(cx - sx * (armLen / 2), y, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(armLen, 0.006, barThick);
        dummy.updateMatrix();
        bracketRef.current!.setMatrixAt(idx, dummy.matrix);
        bracketRef.current!.setColorAt(idx, scratchColor);
        idx += 1;

        dummy.position.set(cx, y, cz - sz * (armLen / 2));
        dummy.scale.set(barThick, 0.006, armLen);
        dummy.updateMatrix();
        bracketRef.current!.setMatrixAt(idx, dummy.matrix);
        bracketRef.current!.setColorAt(idx, scratchColor);
        idx += 1;
      }
    });

    if (floorHaloRef.current) {
      floorHaloRef.current.instanceMatrix.needsUpdate = true;
      if (floorHaloRef.current.instanceColor) floorHaloRef.current.instanceColor.needsUpdate = true;
    }
    bracketRef.current.instanceMatrix.needsUpdate = true;
    if (bracketRef.current.instanceColor) {
      bracketRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, heroDemoPhase, dummy, scratchColor]);

  const showDispatchPathway =
    heroDemoPhase === "dispatch" || seats.some((s) => s.id === "A4" && s.status === "DISPATCHED");
  const labelsActive = showLabels && (roofOpen || scrollInside);
  const seatA4 = seats.find((s) => s.id === "A4");
  const seatB1 = seats.find((s) => s.id === "B1");
  const phoneSafe = seatB1?.status === "SAFE" && seatB1.postureContext === "LOOKING_DOWN_PHONE";
  const dispatched = seatA4?.status === "DISPATCHED" && !heroDemoPhase;
  const a4IsCodeBlue = (heroDemoPhase && heroDemoPhase !== "calm") || seatA4?.status === "CRITICAL_FAINT";

  return (
    <group>
      <FrontdeskDispatchPulseRing />
      <group ref={aiOverlayGroupRef}>
        <IlluminatedDispatchPathway active={(roofOpen || scrollInside) && showDispatchPathway} />

        {/* 1 InstancedMesh for ALL 8 seat floor rings (8 -> 1 draw call!) */}
        <instancedMesh ref={floorHaloRef} args={[HALO_GEOS.floorRing, undefined, 8]}>
          <meshBasicMaterial
            color="#FFFFFF"
            transparent
            opacity={0.72}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </instancedMesh>

        {/* 1 InstancedMesh for ALL 64 floor brackets */}
        <instancedMesh ref={bracketRef} args={[undefined, undefined, maxSegments]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial ref={bracketMatRef} color="#FFFFFF" />
        </instancedMesh>

        {/* Single Pulsing Code Blue Shockwave Ring on Seat A4 */}
        {a4IsCodeBlue && (
          <mesh
            ref={a4ShockRef}
            position={[SEAT_COORDS.A4[0], 0.038, SEAT_COORDS.A4[1]]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={HALO_GEOS.shockRing}
          >
            <meshBasicMaterial
              ref={a4ShockMatRef}
              color="#FF3B5C"
              transparent
              opacity={0.7}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}

        {/* Alert/Selected Seat Billboard Sprites (only active/focused seats -> keeps draw calls ultra-low!) */}
        {labelsActive &&
          !minimalMode &&
          seats.map((seat: SeatState) => {
            const coords = SEAT_COORDS[seat.id];
            if (!coords) return null;
            const effectiveStatus =
              seat.id === "A4" && heroDemoPhase
                ? heroDemoPhase === "calm"
                  ? "SAFE"
                  : "CRITICAL_FAINT"
                : seat.status;
            const meta = getStatusMeta(effectiveStatus);
            const isCodeBlue = effectiveStatus === "CRITICAL_FAINT";
            const isAlert = isAlertStatus(effectiveStatus);
            const isSel = selectedSeatId === seat.id;

            const skipGeneric = (station === 3 || station === 4 || !!selectedSeatId) && !isSel;
            if (skipGeneric || (!isAlert && !isSel)) return null;

            const labelText = `${seat.id} · ${meta.shortLabel} · ${Math.round(seat.metrics.headTiltDeg)}°`;
            return (
              <BillboardLabelSprite
                key={`sp-${seat.id}`}
                position={[coords[0], 1.86, coords[1]]}
                text={labelText}
                accentHex={meta.hex}
                bgHex={
                  isCodeBlue
                    ? "rgba(255, 241, 242, 0.96)"
                    : isSel
                      ? "rgba(240, 249, 255, 0.96)"
                      : "rgba(255, 255, 255, 0.94)"
                }
                textHex={isCodeBlue ? "#9F1239" : "#0F172A"}
                borderHex={isCodeBlue ? "#FB7185" : isSel ? "#0284C7" : "#CBD5E1"}
                scale={isSel && station !== undefined ? [1.16, 0.27, 1] : [1.75, 0.44, 1]}
              />
            );
          })}

        {/* Stage-Focused Pure WebGL Sprite Callouts */}
        {labelsActive && !minimalMode && station === 3 && !selectedSeatId && (
          <>
            <BillboardLabelSprite
              position={[SEAT_COORDS.B1[0], 2.02, SEAT_COORDS.B1[1]]}
              text={
                phoneSafe
                  ? "B1 · PHONE GUARD · SAFE"
                  : "B1 · " + (seatB1 ? getStatusMeta(seatB1.status).shortLabel : "—")
              }
              accentHex={phoneSafe ? "#34D399" : "#f8fafc"}
              bgHex={phoneSafe ? "rgba(6, 78, 59, 0.94)" : "#334155"}
              textHex="#FFFFFF"
              borderHex={phoneSafe ? "#34D399" : "#94a3b8"}
              scale={[1.28, 0.303, 1]}
            />
          </>
        )}

        {labelsActive && !minimalMode && station === 4 && !selectedSeatId && seatA4 && (
          <>
            <BillboardLabelSprite
              position={[SEAT_COORDS.A4[0], 2.06, SEAT_COORDS.A4[1]]}
              text={
                dispatched
                  ? "A4 · NURSE DISPATCHED"
                  : a4IsCodeBlue
                    ? `A4 · FAINT DETECTED · ${Math.round(heroDemoPhase ? 36 : seatA4.metrics.headTiltDeg)}°`
                    : `A4 · ${seatA4.status.replaceAll("_", " ")}`
              }
              accentHex={
                dispatched ? "#7c3aed" : getStatusMeta(a4IsCodeBlue ? "CRITICAL_FAINT" : seatA4.status).hex
              }
              bgHex={a4IsCodeBlue ? "rgba(255, 241, 242, 0.97)" : "#f8fafc"}
              textHex={a4IsCodeBlue ? "#9F1239" : "#334155"}
              borderHex={a4IsCodeBlue ? "#FB7185" : "#c4b5fd"}
              scale={[1.32, 0.31, 1]}
            />
          </>
        )}

        {labelsActive && !minimalMode && station === undefined && (
          <BillboardLabelSprite
            position={[FRONTDESK_STATION.x, 2.38, FRONTDESK_STATION.z]}
            text="FRONTDESK TRIAGE"
            accentHex="#0284C7"
            bgHex="rgba(15, 23, 42, 0.9)"
            textHex="#FFFFFF"
            borderHex="#38BDF8"
            scale={[1.72, 0.42, 1]}
          />
        )}

        {/* Dashboard-only 3D Silent SOS Hand Sprites (never rendered on public landing tour!) */}
        {labelsActive && !minimalMode && station === undefined && isSilentSosEnabled() && (
          <DashboardSosSprites3D />
        )}
      </group>
    </group>
  );
}

const DashboardSosSprites3D = memo(function DashboardSosSprites3D() {
  const requests = useSosStaffStore((s) => s.requests);
  const bySeat = useMemo(() => {
    const map = new Map<string, { count: number; urgent: boolean }>();
    for (const r of requests) {
      if (r.status === "CLOSED") continue;
      const cur = map.get(r.seatId) ?? { count: 0, urgent: false };
      cur.count += 1;
      if (r.urgent) cur.urgent = true;
      map.set(r.seatId, cur);
    }
    return Array.from(map.entries());
  }, [requests]);

  if (bySeat.length === 0) return null;

  return (
    <>
      {bySeat.map(([seatId, info]) => {
        const coords = SEAT_COORDS[seatId];
        if (!coords) return null;
        const label = info.urgent
          ? `HAND · ${seatId} URGENT REQUEST${info.count > 1 ? ` (${info.count})` : ""}`
          : `HAND · ${seatId} PATIENT REQUEST${info.count > 1 ? ` (${info.count})` : ""}`;
        return (
          <BillboardLabelSprite
            key={`sos3d-${seatId}`}
            position={[coords[0], 2.34, coords[1]]}
            text={label}
            accentHex={info.urgent ? "#FB7185" : "#2DD4BF"}
            bgHex={info.urgent ? "rgba(159, 18, 57, 0.96)" : "rgba(15, 118, 110, 0.96)"}
            textHex="#FFFFFF"
            borderHex={info.urgent ? "#FDA4AF" : "#99F6E4"}
            scale={[1.88, 0.42, 1]}
          />
        );
      })}
    </>
  );
});
