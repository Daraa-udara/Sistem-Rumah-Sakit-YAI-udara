"use client";

import React, { Component, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { SANDBOX_SEAT_ORDER, type SandboxCameraId, type SandboxSeatId } from "@/lib/sandbox/config";
import {
  computeRouteForAnchor,
  SANDBOX_CAMERA_TABLE,
  SANDBOX_PHYSICAL_ANCHORS,
} from "@/lib/sandbox/layout";
import type {
  SandboxAnchorId,
  SandboxPlanConfig,
  SandboxPlaybackSnapshot,
  SandboxSnapshotParticipant,
} from "@/lib/sandbox/types";
import SandboxRoomSVG from "./SandboxRoomSVG";

interface SandboxRoom3DProps {
  plan: SandboxPlanConfig;
  snapshot: SandboxPlaybackSnapshot;
  travelSpeed: number;
  editable?: boolean;
  onMoveSeat?: (seatId: SandboxSeatId, targetAnchor: SandboxAnchorId) => void;
  onResetLayout?: () => void;
  onSelectIncident?: (eventId: string) => void;
  selectedIncidentId?: string | null;
}

function probeWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

class SandboxWebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function seatColorHex(p: SandboxSnapshotParticipant | undefined, isSelected: boolean): string {
  if (isSelected) return "#4F46E5";
  if (!p) return "#CBD5E1";
  switch (p.incidentStage) {
    case "unnoticed":
    case "awaiting_nurse":
      return "#E11D48";
    case "nurse_en_route":
      return "#F97316";
    case "on_scene":
      return "#4F46E5";
    case "awaiting_bay":
      return "#D97706";
    default:
      return "#0284C7";
  }
}

function SandboxSceneContent({
  plan,
  snapshot,
  travelSpeed,
  editable,
  selectedSeat,
  onClickAnchor,
}: {
  plan: SandboxPlanConfig;
  snapshot: SandboxPlaybackSnapshot;
  travelSpeed: number;
  editable: boolean;
  selectedSeat: SandboxSeatId | null;
  onClickAnchor: (anchorId: SandboxAnchorId) => void;
}) {
  const anchorToSeat = useMemo(() => {
    const map = new Map<SandboxAnchorId, SandboxSeatId>();
    for (const sid of SANDBOX_SEAT_ORDER) {
      map.set(plan.layout[sid], sid);
    }
    return map;
  }, [plan.layout]);

  const outageSet = useMemo(
    () => new Set<SandboxCameraId>(snapshot.activeOutageCameras),
    [snapshot.activeOutageCameras],
  );

  // Build active route Three.Line objects cleanly (avoids SVG <line> JSX collision)
  const routeLines = useMemo(() => {
    return snapshot.nurses
      .filter((n) => n.status !== "idle" && n.seatOrIntake)
      .map((n) => {
        const anchorId: SandboxAnchorId | "INTAKE" =
          n.seatOrIntake === "INTAKE" || n.seatOrIntake === "Intake"
            ? "INTAKE"
            : plan.layout[n.seatOrIntake as SandboxSeatId] ?? "A1";
        const route = computeRouteForAnchor(anchorId, travelSpeed);
        const pts = route.points.map((pt) => new THREE.Vector3(pt[0], 0.08, pt[2]));
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({
          color: n.status === "returning" ? "#64748B" : "#4F46E5",
        });
        const lineObj = new THREE.Line(geo, mat);
        return { key: `r-${n.nurseIndex}`, geo, mat, lineObj };
      });
  }, [snapshot.nurses, plan.layout, travelSpeed]);

  useEffect(() => {
    return () => {
      routeLines.forEach((l) => {
        l.geo.dispose();
        l.mat.dispose();
      });
    };
  }, [routeLines]);

  return (
    <>
      <color attach="background" args={["#F1F5F9"]} />
      <ambientLight intensity={0.95} />
      <directionalLight position={[6, 12, 7]} intensity={0.9} color="#FFFBF0" />
      <hemisphereLight args={["#E0F2FE", "#CBD5E1", 0.5]} />

      {/* Floor slab */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.5, 0, -0.8]}>
        <planeGeometry args={[14.5, 9.6]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.65} />
      </mesh>
      <gridHelper args={[14, 14, "#CBD5E1", "#E2E8F0"]} position={[0.5, 0.01, -0.8]} />

      {/* Low cutaway back walls */}
      <mesh position={[0.5, 0.9, -5.5]}>
        <boxGeometry args={[14.5, 1.8, 0.18]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.75} />
      </mesh>
      <mesh position={[-6.65, 0.9, -0.8]}>
        <boxGeometry args={[0.18, 1.8, 9.6]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.75} />
      </mesh>

      {/* Central aisle floor strip (x = 0 between Zone A and Zone B) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.05]}>
        <planeGeometry args={[1.1, 6.2]} />
        <meshStandardMaterial color="#E0E7FF" roughness={0.5} />
      </mesh>

      {/* Frontdesk Nurse Dispatch Console */}
      <group position={[-1.58, 0, -3.75]}>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[2.9, 1.04, 0.9]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.52, 0.46]}>
          <boxGeometry args={[2.7, 0.88, 0.06]} />
          <meshStandardMaterial color="#C8A27A" roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.06, 0]}>
          <boxGeometry args={[3.0, 0.08, 1.0]} />
          <meshStandardMaterial color="#4F46E5" roughness={0.35} />
        </mesh>
      </group>

      {/* Doctor Bays along East wall */}
      <group position={[6.1, 0, -0.4]}>
        {Array.from({ length: plan.doctorBays }, (_, idx) => {
          const occ = snapshot.bays[idx];
          const zOff = (idx - (plan.doctorBays - 1) / 2) * 1.9;
          return (
            <group key={idx} position={[0, 0, zOff]}>
              <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.1, 1.6]} />
                <meshStandardMaterial color={occ ? "#BAE6FD" : "#E0F2FE"} roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.35, 0]}>
                <boxGeometry args={[1.45, 0.45, 0.72]} />
                <meshStandardMaterial color={occ ? "#0284C7" : "#FFFFFF"} roughness={0.45} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Wall-mounted AI Cameras (V1..V4) & translucent coverage pads */}
      {(Object.keys(SANDBOX_CAMERA_TABLE) as SandboxCameraId[]).map((camId) => {
        const def = SANDBOX_CAMERA_TABLE[camId];
        const active =
          plan.observationMode === "assisted" && plan.cameras[camId].enabled && !outageSet.has(camId);
        const coveredAnchors = (Object.keys(SANDBOX_PHYSICAL_ANCHORS) as SandboxAnchorId[])
          .filter((aid) => SANDBOX_PHYSICAL_ANCHORS[aid].coveredByCameras.includes(camId))
          .map((aid) => SANDBOX_PHYSICAL_ANCHORS[aid]);
        const cx = coveredAnchors.reduce((acc, a) => acc + a.x, 0) / Math.max(1, coveredAnchors.length);
        const cz = coveredAnchors.reduce((acc, a) => acc + a.z, 0) / Math.max(1, coveredAnchors.length);
        return (
          <group key={camId}>
            <mesh position={[def.x, 1.55, def.z < 0 ? -5.3 : 3.2]}>
              <sphereGeometry args={[0.18, 12, 10]} />
              <meshStandardMaterial
                color={active ? "#4F46E5" : "#E11D48"}
                emissive={active ? "#4F46E5" : "#E11D48"}
                emissiveIntensity={0.35}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.02, cz]}>
              <planeGeometry args={[3.6, 2.0]} />
              <meshBasicMaterial
                color={active ? "#4F46E5" : "#E11D48"}
                transparent
                opacity={active ? 0.1 : 0.08}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Physical Seat Anchors & Articulated Waiting Chairs */}
      {(Object.keys(SANDBOX_PHYSICAL_ANCHORS) as SandboxAnchorId[]).map((anchorId) => {
        const anchor = SANDBOX_PHYSICAL_ANCHORS[anchorId];
        const seatId = anchorToSeat.get(anchorId);
        if (!seatId && !editable) return null;

        const participant = seatId ? snapshot.seatedBySeatId[seatId] : undefined;
        const isSelected = Boolean(seatId && selectedSeat === seatId);
        const color = seatId ? seatColorHex(participant, isSelected) : "#A5B4FC";

        return (
          <group
            key={anchorId}
            position={[anchor.x, 0, anchor.z]}
            onClick={(e) => {
              e.stopPropagation();
              onClickAnchor(anchorId);
            }}
          >
            {/* Floor snap ring (prominent when editing or selected) */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
              <ringGeometry args={[0.48, 0.62, 24]} />
              <meshBasicMaterial
                color={isSelected ? "#4F46E5" : seatId ? color : "#6366F1"}
                transparent
                opacity={isSelected ? 0.95 : editable ? 0.65 : 0.4}
              />
            </mesh>

            {seatId ? (
              <>
                {/* Chair base + backrest */}
                <mesh position={[0, 0.28, 0]}>
                  <boxGeometry args={[0.72, 0.12, 0.68]} />
                  <meshStandardMaterial color={color} roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.62, 0.28]}>
                  <boxGeometry args={[0.72, 0.62, 0.1]} />
                  <meshStandardMaterial color={color} roughness={0.45} />
                </mesh>
                {/* Seated patient figurine if occupied */}
                {participant && (
                  <group
                    position={[0, 0.36, -0.02]}
                    rotation={[
                      0,
                      0,
                      participant.incidentKind === "code_blue" &&
                      participant.incidentStage !== "none" &&
                      participant.incidentStage !== "completed"
                        ? 0.55
                        : 0,
                    ]}
                  >
                    <mesh position={[0, 0.32, 0]}>
                      <capsuleGeometry args={[0.16, 0.34, 6, 10]} />
                      <meshStandardMaterial color="#334155" roughness={0.6} />
                    </mesh>
                    <mesh position={[0, 0.72, 0]}>
                      <sphereGeometry args={[0.15, 12, 10]} />
                      <meshStandardMaterial color="#E2E8F0" roughness={0.5} />
                    </mesh>
                  </group>
                )}
              </>
            ) : (
              /* Open floor snap target (X1/X2) */
              <mesh position={[0, 0.05, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 0.05, 16]} />
                <meshStandardMaterial color="#C7D2FE" roughness={0.4} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Active nurse route lines */}
      {routeLines.map((rl) => (
        <primitive key={rl.key} object={rl.lineObj} />
      ))}

      {/* Animated Nurse Tokens */}
      {snapshot.nurses.map((nurse) => (
        <group key={`n3d-${nurse.nurseIndex}`} position={[nurse.x, 0, nurse.z]}>
          <mesh position={[0, 0.55, 0]}>
            <capsuleGeometry args={[0.18, 0.55, 6, 10]} />
            <meshStandardMaterial
              color={nurse.status === "idle" ? "#334155" : "#4F46E5"}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[0, 1.05, 0]}>
            <sphereGeometry args={[0.16, 12, 10]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.4} />
          </mesh>
        </group>
      ))}

      <OrbitControls
        enablePan={true}
        enableZoom={true}
        maxPolarAngle={Math.PI / 2.2}
        minDistance={5}
        maxDistance={19}
        target={[0.5, 0.2, -0.5]}
      />
    </>
  );
}

export default function SandboxRoom3D(props: SandboxRoom3DProps) {
  const { plan, snapshot, travelSpeed, editable = true, onMoveSeat, onResetLayout } = props;
  const [webglReady, setWebglReady] = useState<boolean>(() => probeWebGLSupport());
  const [contextLost, setContextLost] = useState(false);
  const [selectedSeat, setSelectedSeat] = useState<SandboxSeatId | null>(null);

  const anchorToSeat = useMemo(() => {
    const map = new Map<SandboxAnchorId, SandboxSeatId>();
    for (const sid of SANDBOX_SEAT_ORDER) {
      map.set(plan.layout[sid], sid);
    }
    return map;
  }, [plan.layout]);

  const handleClickAnchor = (anchorId: SandboxAnchorId) => {
    const occupantSeat = anchorToSeat.get(anchorId);
    if (!editable) return;
    if (!selectedSeat) {
      if (occupantSeat) setSelectedSeat(occupantSeat);
      return;
    }
    if (occupantSeat === selectedSeat) {
      setSelectedSeat(null);
      return;
    }
    if (onMoveSeat) onMoveSeat(selectedSeat, anchorId);
    setSelectedSeat(null);
  };

  const fallbackView = (
    <div data-sandbox-webgl-fallback="true" className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>3D view unavailable (WebGL disabled or context lost)</strong> — using the interactive 2D room editor with identical routes and camera coverage.
        </span>
      </div>
      <SandboxRoomSVG
        plan={plan}
        snapshot={snapshot}
        travelSpeed={travelSpeed}
        editable={editable}
        onMoveSeat={onMoveSeat}
        onResetLayout={onResetLayout}
        onSelectIncident={props.onSelectIncident}
        selectedIncidentId={props.selectedIncidentId}
      />
    </div>
  );

  if (!webglReady || contextLost) {
    return fallbackView;
  }

  return (
    <div className="space-y-2" data-sandbox-3d-editor="true">
      {/* 3D Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[11px] text-indigo-950">
        <span>
          {selectedSeat ? (
            <>
              Selected <strong>Seat {selectedSeat}</strong> (currently at{" "}
              <span className="font-mono">{plan.layout[selectedSeat]}</span> ·{" "}
              {computeRouteForAnchor(plan.layout[selectedSeat], travelSpeed).travelSec}s walk). Click any chair or open indigo floor slot (<span className="font-mono">X1/X2</span>) to move/swap.
            </>
          ) : (
            <>
              <strong>3D Interactive Layout Editor ({plan.name}):</strong> Click a chair to move or swap it, drag to orbit. Changes recalculate routes &amp; camera coverage.
            </>
          )}
        </span>
        <div className="flex items-center gap-1.5">
          {selectedSeat && (
            <button
              type="button"
              onClick={() => setSelectedSeat(null)}
              className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
            >
              Cancel
            </button>
          )}
          {onResetLayout && (
            <button
              type="button"
              onClick={() => {
                setSelectedSeat(null);
                onResetLayout();
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset layout
            </button>
          )}
        </div>
      </div>

      {/* Quick Accessible Seat Move Controls (Keyboard + Touch friendly parity with 3D click) */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
        <span className="text-slate-500 uppercase tracking-wider mr-1">Seats:</span>
        {SANDBOX_SEAT_ORDER.map((sid) => {
          const anchor = plan.layout[sid];
          const sec = computeRouteForAnchor(anchor, travelSpeed).travelSec;
          const active = selectedSeat === sid;
          return (
            <button
              key={sid}
              type="button"
              onClick={() => handleClickAnchor(anchor)}
              className={`rounded border px-2 py-0.5 transition cursor-pointer ${
                active
                  ? "border-indigo-600 bg-indigo-600 text-white font-bold"
                  : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
              }`}
            >
              {sid}
              {anchor !== sid ? `→${anchor}` : ""} ({sec}s)
            </button>
          );
        })}
        {(["X1", "X2"] as const).map((extra) => {
          if (anchorToSeat.has(extra)) return null;
          return (
            <button
              key={extra}
              type="button"
              disabled={!selectedSeat}
              onClick={() => handleClickAnchor(extra)}
              className={`rounded border border-dashed px-2 py-0.5 transition ${
                selectedSeat
                  ? "border-indigo-400 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                  : "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
              }`}
            >
              +{extra} ({computeRouteForAnchor(extra, travelSpeed).travelSec}s)
            </button>
          );
        })}
      </div>

      {/* Single Lightweight Isolated WebGL Canvas */}
      <SandboxWebGLErrorBoundary fallback={fallbackView}>
        <div className="h-[310px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <Canvas
            dpr={[1, 1.25]}
            camera={{ position: [0.5, 9.2, 8.8], fov: 42 }}
            gl={{ antialias: true, powerPreference: "default" }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (e) => {
                e.preventDefault();
                setContextLost(true);
              });
            }}
          >
            <SandboxSceneContent
              plan={plan}
              snapshot={snapshot}
              travelSpeed={travelSpeed}
              editable={editable}
              selectedSeat={selectedSeat}
              onClickAnchor={handleClickAnchor}
            />
          </Canvas>
        </div>
      </SandboxWebGLErrorBoundary>
    </div>
  );
}
