"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { AlertTriangle, ShieldCheck, Stethoscope } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { DOCTOR_DOOR, FRONTDESK_STATION, SEAT_COORDS } from "./WaitingRoomInterior";
import type { HeroDemoPhase } from "./WardCharacters";
import type { SeatState } from "@/lib/types";

export type OverlayDomRegistry = React.MutableRefObject<Map<string, HTMLDivElement | null>>;

/** Expanding clean clinical pulse ring above Frontdesk Console whenever a nurse is dispatched. */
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
    progressRef.current += Math.min(delta, 0.08);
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
      <ringGeometry args={[0.38, 0.52, 32]} />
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

/** Animated glowing floor pathway from Seat A4 -> Frontdesk -> Doctor/ER Bay during Dispatch showcase */
function IlluminatedDispatchPathway({ active }: { active: boolean }) {
  const pulseRef = useRef<THREE.MeshBasicMaterial>(null);

  const pathPoints = useMemo<[number, number, number][]>(() => {
    const a4 = SEAT_COORDS.A4;
    return [
      [a4[0], 0.045, a4[1] + 0.78],
      [0, 0.045, a4[1] + 0.78],
      [0, 0.045, -3.15],
      [FRONTDESK_STATION.x + 1.2, 0.045, -3.15],
      [0, 0.045, -3.15],
      [DOCTOR_DOOR.x, 0.045, -3.15],
      [DOCTOR_DOOR.x, 0.045, DOCTOR_DOOR.z + 0.75],
    ];
  }, []);

  useFrame((state) => {
    if (pulseRef.current) {
      pulseRef.current.opacity = 0.25 + (Math.sin(state.clock.elapsedTime * 4.5) * 0.5 + 0.5) * 0.45;
    }
  });

  if (!active) return null;

  return (
    <group>
      <Line points={pathPoints} color="#E11D48" lineWidth={4} transparent opacity={0.95} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[DOCTOR_DOOR.x, 0.032, DOCTOR_DOOR.z + 0.7]}>
        <ringGeometry args={[0.62, 0.85, 28]} />
        <meshBasicMaterial
          ref={pulseRef}
          color="#E11D48"
          transparent
          opacity={0.5}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Clean Floating Status Ring hovering above every 3D waiting seat */
function FloatingSeatHalo({
  x,
  z,
  hex,
  isCodeBlue,
  isPhoneGuard,
  isAlert,
  subtle,
}: {
  x: number;
  z: number;
  hex: string;
  isCodeBlue: boolean;
  isPhoneGuard: boolean;
  isAlert: boolean;
  subtle: boolean;
}) {
  const haloRef = useRef<THREE.Group>(null);
  const strobeRingRef = useRef<THREE.Mesh>(null);
  const strobeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const phoneHaloRef = useRef<THREE.Mesh>(null);
  const hexFrameRef = useRef<THREE.LineLoop>(null);

  const hexGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.62, Math.sin(a) * 0.56, 0));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);

  useEffect(() => () => hexGeo.dispose(), [hexGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (haloRef.current) {
      haloRef.current.position.y = 1.44 + Math.sin(t * (isCodeBlue ? 3.5 : 1.8) + x) * 0.025;
      haloRef.current.rotation.z = t * (isCodeBlue ? 1.4 : 0.45);
    }
    if (isCodeBlue && strobeRingRef.current && strobeMatRef.current) {
      const wave = (t * 1.25) % 1;
      const s = 0.68 + wave * 1.15;
      strobeRingRef.current.scale.set(s, s, 1);
      strobeMatRef.current.opacity = 0.78 * (1 - wave);
    }
    if (isCodeBlue && hexFrameRef.current) {
      hexFrameRef.current.position.y = 0.88 + Math.sin(t * 2.4) * 0.03;
    }
    if (isPhoneGuard && phoneHaloRef.current) {
      const sc = 1 + Math.sin(t * 2.2) * 0.04;
      phoneHaloRef.current.scale.set(sc, sc, 1);
    }
  });

  return (
    <group position={[x, 0, z]}>
      {(!subtle || isCodeBlue || isAlert) && (
        <group ref={haloRef} position={[0, 1.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh>
            <torusGeometry args={[0.35, isCodeBlue ? 0.028 : isAlert ? 0.02 : 0.014, 10, 32]} />
            <meshStandardMaterial
              color={hex}
              emissive={hex}
              emissiveIntensity={isCodeBlue ? 0.9 : isAlert ? 0.55 : 0.18}
              roughness={0.3}
            />
          </mesh>
          <mesh>
            <ringGeometry args={[0.29, 0.42, 32]} />
            <meshBasicMaterial
              color={hex}
              transparent
              opacity={isCodeBlue ? 0.24 : isAlert ? 0.14 : 0.05}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {isPhoneGuard && (
        <group>
          <mesh ref={phoneHaloRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]}>
            <ringGeometry args={[0.56, 0.68, 36]} />
            <meshStandardMaterial
              color="#10B981"
              emissive="#10B981"
              emissiveIntensity={1.35}
              transparent
              opacity={0.9}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
            <circleGeometry args={[0.56, 32]} />
            <meshBasicMaterial
              color="#10B981"
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {isCodeBlue && (
        <>
          {/* Dual-Tone Waist AI Radar Ring (Crimson Inner + Cyan Outer) */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.56, 0.06]}>
            <ringGeometry args={[0.48, 0.55, 36]} />
            <meshBasicMaterial color="#FF3B5C" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.555, 0.06]}>
            <ringGeometry args={[0.63, 0.69, 36]} />
            <meshBasicMaterial color="#00E5FF" transparent opacity={0.78} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <lineLoop ref={hexFrameRef} geometry={hexGeo} position={[0, 0.88, 0.36]}>
            <lineBasicMaterial color="#FF3B5C" transparent opacity={0.75} />
          </lineLoop>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]}>
            <ringGeometry args={[0.56, 0.68, 32]} />
            <meshBasicMaterial
              color="#E11D48"
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh
            ref={strobeRingRef}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.024, 0]}
          >
            <ringGeometry args={[0.68, 0.84, 32]} />
            <meshBasicMaterial
              ref={strobeMatRef}
              color="#E11D48"
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </>
      )}

      {isAlert && !isCodeBlue && !subtle && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[0.64, 0.74, 28]} />
          <meshBasicMaterial
            color={hex}
            transparent
            opacity={0.42}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

const ANCHOR_POINTS: Record<string, [number, number, number]> = {
  "callout-a4": [SEAT_COORDS.A4[0], 1.95, SEAT_COORDS.A4[1]],
  "callout-b1": [SEAT_COORDS.B1[0], 1.92, SEAT_COORDS.B1[1]],
  "callout-a1": [SEAT_COORDS.A1[0], 1.85, SEAT_COORDS.A1[1]],
  "callout-dispatch": [0.35, 1.55, -2.95],
  ...Object.fromEntries(
    Object.entries(SEAT_COORDS).map(([id, [x, z]]) => [`seat-${id}`, [x, 1.72, z]]),
  ),
};

/**
 * Zero-Portal 60 FPS 3D-to-2D Projector inside <Canvas>.
 * Updates DOM callout positions directly via GPU `translate3d` without React re-renders or Drei <Html> roots.
 */
function SpatialCalloutProjector({ domRegistry }: { domRegistry: OverlayDomRegistry }) {
  const { camera, size } = useThree();
  const vec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const map = domRegistry.current;
    const w = size.width;
    const h = size.height;
    if (w <= 0 || h <= 0) return;

    map.forEach((el, key) => {
      if (!el) return;
      const anchor = ANCHOR_POINTS[key];
      if (!anchor) return;
      vec.set(anchor[0], anchor[1], anchor[2]).project(camera);
      const behind = vec.z > 1 || vec.z < -1;
      if (behind) {
        el.style.opacity = "0";
        return;
      }
      const sx = (vec.x * 0.5 + 0.5) * w;
      const sy = (-vec.y * 0.5 + 0.5) * h;
      el.style.opacity = "1";
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  });

  return null;
}

/** 3D Scene Overlays (Brackets, Halos, Dispatch Pathway, & 3D->2D Projector) */
export default function NeonTelemetryOverlays({
  roofOpen,
  heroDemoPhase = null,
  minimalMode = false,
  station,
  domRegistry,
}: {
  roofOpen: boolean;
  showLabels?: boolean;
  selectedSeatId?: string | null;
  heroDemoPhase?: HeroDemoPhase;
  minimalMode?: boolean;
  station?: number;
  domRegistry: OverlayDomRegistry;
}) {
  const seats = useWardStore((s) => s.seats);
  const bracketRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const maxSegments = 8 * 8;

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

    for (const seat of seats.slice(0, 8)) {
      const coords = SEAT_COORDS[seat.id];
      if (!coords) continue;
      const effectiveStatus =
        seat.id === "A4" && heroDemoPhase
          ? heroDemoPhase === "calm"
            ? "SAFE"
            : "CRITICAL_FAINT"
          : seat.status;
      scratchColor.set(getStatusMeta(effectiveStatus).hex);
      for (const [sx, sz] of corners) {
        const cx = coords[0] + sx * halfW;
        const cz = coords[1] + sz * halfD;
        dummy.position.set(cx - sx * (armLen / 2), y, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(armLen, 0.006, barThick);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, scratchColor);
        idx += 1;

        dummy.position.set(cx, y, cz - sz * (armLen / 2));
        dummy.scale.set(barThick, 0.006, armLen);
        dummy.updateMatrix();
        bracketRef.current.setMatrixAt(idx, dummy.matrix);
        bracketRef.current.setColorAt(idx, scratchColor);
        idx += 1;
      }
    }

    bracketRef.current.instanceMatrix.needsUpdate = true;
    if (bracketRef.current.instanceColor) {
      bracketRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, heroDemoPhase, dummy, scratchColor]);

  const showDispatchPathway = heroDemoPhase === "dispatch" || station === 3;

  return (
    <group>
      <SpatialCalloutProjector domRegistry={domRegistry} />
      <FrontdeskDispatchPulseRing />
      <IlluminatedDispatchPathway active={roofOpen && showDispatchPathway} />

      <instancedMesh ref={bracketRef} args={[undefined, undefined, maxSegments]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#FFFFFF" />
      </instancedMesh>

      {seats.map((seat) => {
        const coords = SEAT_COORDS[seat.id];
        if (!coords) return null;
        const effectiveStatus =
          seat.id === "A4" && heroDemoPhase
            ? heroDemoPhase === "calm"
              ? "SAFE"
              : "CRITICAL_FAINT"
            : seat.status;
        const meta = getStatusMeta(effectiveStatus);
        const isPhoneGuard =
          seat.postureContext === "LOOKING_DOWN_PHONE" &&
          effectiveStatus === "SAFE" &&
          (station === 1 || !minimalMode);
        return (
          <FloatingSeatHalo
            key={`halo-${seat.id}`}
            x={coords[0]}
            z={coords[1]}
            hex={meta.hex}
            isCodeBlue={effectiveStatus === "CRITICAL_FAINT"}
            isPhoneGuard={isPhoneGuard}
            isAlert={isAlertStatus(effectiveStatus)}
            subtle={minimalMode}
          />
        );
      })}
    </group>
  );
}

/**
 * Pure Native React Spatial Callout Layer (rendered outside <Canvas>, positioned at 60 FPS by SpatialCalloutProjector).
 * Zero React 19 portal warnings, zero removeChild crashes, crisp hardware-accelerated rendering.
 */
export function SpatialCalloutLayer({
  roofOpen,
  showLabels,
  selectedSeatId,
  heroDemoPhase = null,
  minimalMode = false,
  station,
  domRegistry,
}: {
  roofOpen: boolean;
  showLabels: boolean;
  selectedSeatId: string | null;
  heroDemoPhase?: HeroDemoPhase;
  minimalMode?: boolean;
  station?: number;
  domRegistry: OverlayDomRegistry;
}) {
  const seats = useWardStore((s) => s.seats);
  const seatA4 = seats.find((s) => s.id === "A4");

  const bindRef = (key: string) => (el: HTMLDivElement | null) => {
    if (el) domRegistry.current.set(key, el);
    else domRegistry.current.delete(key);
  };

  if (!showLabels || !roofOpen) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* 1. Primary Seat A4 Spatial Callout (Hero Loop OR Station 2 Faint Alert) */}
      {minimalMode && heroDemoPhase && heroDemoPhase !== "calm" && (
        <div
          ref={bindRef("callout-a4")}
          style={{ opacity: 0 }}
          className="absolute left-0 top-0 z-20 will-change-transform"
        >
          <div className="flex flex-col items-center">
            <div
              className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-bold shadow-lg backdrop-blur-md ${
                heroDemoPhase === "dispatch"
                  ? "border-violet-300 bg-white/96 text-slate-900"
                  : "border-rose-400 bg-white/96 text-rose-800"
              }`}
            >
              {heroDemoPhase === "dispatch" ? (
                <>
                  <Stethoscope className="h-3.5 w-3.5 text-violet-600" />
                  <span>Nurse En Route · 10s SLA</span>
                  <span className="font-mono text-[10px] font-bold text-rose-600">→ ER Bay</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                  <span>Faint Detected · 1.8s</span>
                  <span className="text-slate-400">→</span>
                  <span className="text-sky-700">Alerting Nurse</span>
                </>
              )}
            </div>
            <div className="h-3 w-px bg-rose-400/80" />
          </div>
        </div>
      )}

      {!minimalMode && station === 2 && !selectedSeatId && seatA4 && (
        <div
          ref={bindRef("callout-a4")}
          style={{ opacity: 0 }}
          className="absolute left-0 top-0 z-20 will-change-transform"
        >
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-400 bg-rose-50/98 px-3 py-1 text-[11px] font-bold text-rose-800 shadow-lg">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
              <span>A4 · Faint Detected · 1.8s</span>
              <span className="font-mono text-[10px] text-rose-600">
                {seatA4.metrics.headTiltDeg.toFixed(0)}°
              </span>
            </div>
            <div className="h-2.5 w-px bg-rose-400/80" />
          </div>
        </div>
      )}

      {/* 2. Station 1 (AI Detection): Phone-Safe Spotlight on Seat B1 + Normal Posture Pill on Seat A1 */}
      {!minimalMode && station === 1 && !selectedSeatId && (
        <>
          <div
            ref={bindRef("callout-b1")}
            style={{ opacity: 0 }}
            className="absolute left-0 top-0 z-20 will-change-transform"
          >
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-400/90 bg-emerald-950/82 px-3 py-1 text-[10.5px] font-bold text-white shadow-lg backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                <span className="font-mono">B1 · PHONE GUARD · SAFE</span>
              </div>
              <div className="h-2.5 w-px bg-emerald-400/80" />
            </div>
          </div>
          <div
            ref={bindRef("callout-a1")}
            style={{ opacity: 0 }}
            className="absolute left-0 top-0 z-15 will-change-transform"
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-cyan-300/70 bg-slate-900/72 px-2.5 py-0.5 font-mono text-[9.5px] font-semibold text-cyan-100 shadow-md backdrop-blur-md">
              SAFE · NORMAL POSTURE
            </div>
          </div>
        </>
      )}

      {/* 3. Station 3 (Nurse Dispatch): Corridor SLA Callout */}
      {!minimalMode && station === 3 && !selectedSeatId && (
        <div
          ref={bindRef("callout-dispatch")}
          style={{ opacity: 0 }}
          className="absolute left-0 top-0 z-20 will-change-transform"
        >
          <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-violet-300 bg-white/96 px-3 py-1 text-[10.5px] font-bold text-slate-900 shadow-lg">
            <Stethoscope className="h-3.5 w-3.5 text-violet-600" />
            <span>Nurse En Route · 10s SLA</span>
            <span className="font-mono text-[10px] text-rose-600">A4 → ER Bay</span>
          </div>
        </div>
      )}

      {/* 4. Non-Overlapping Seat Biometric Pills (Hidden in clean first-impression Hero mode) */}
      {!minimalMode &&
        seats.map((seat: SeatState) => {
          if (station === 1 && seat.id === "B1" && !selectedSeatId) return null;
          if (station === 2 && seat.id === "A4" && !selectedSeatId) return null;

          const meta = getStatusMeta(seat.status);
          const isCodeBlue = seat.status === "CRITICAL_FAINT";
          const isAlert = isAlertStatus(seat.status);
          const isSel = selectedSeatId === seat.id;
          const showFull = isAlert || isSel;

          return (
            <div
              key={`seat-pill-${seat.id}`}
              ref={bindRef(`seat-${seat.id}`)}
              style={{ opacity: 0 }}
              className={`absolute left-0 top-0 will-change-transform ${
                isCodeBlue ? "z-20" : isSel ? "z-15" : "z-10"
              }`}
            >
              {showFull ? (
                <div
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-md ${
                    isCodeBlue
                      ? "border-rose-400 bg-rose-50/96 text-rose-800"
                      : isSel
                        ? "border-sky-500 bg-sky-50/96 text-sky-900"
                        : "border-slate-200 bg-white/95 text-slate-800"
                  }`}
                >
                  {isCodeBlue ? (
                    <AlertTriangle className="h-3 w-3 text-rose-600" />
                  ) : (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.hex }}
                    />
                  )}
                  <span>{seat.id}</span>
                  <span className="font-mono text-[9px]" style={{ color: meta.hex }}>
                    {meta.shortLabel}
                  </span>
                  {seat.status !== "EMPTY" && (
                    <span className="font-mono text-[9px] text-slate-500">
                      {seat.metrics.headTiltDeg.toFixed(0)}°
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/90 bg-white/90 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700 shadow-sm">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: meta.hex }}
                  />
                  <span>{seat.id}</span>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
}
