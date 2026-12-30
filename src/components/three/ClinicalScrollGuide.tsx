"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { ArrowDown, ArrowRight, Eye, ShieldCheck } from "lucide-react";
import { reportWebGLVisibility, subscribeWebGLOwner } from "./webglVisibilityArbiter";

interface ChapterDef {
  id: number;
  code: string;
  shortName: string;
  label: string;
  headline: string;
  subtitle: string;
  window: [number, number, number, number]; // [start, fadeInEnd, fadeOutStart, end]
  midpoint: number;
}

const CHAPTERS: ChapterDef[] = [
  {
    id: 0,
    code: "00",
    shortName: "LENS DIVE-IN",
    label: "00 · INSIDE WATCHGUARD VISION",
    headline: "Between check-in and the doctor, every second matters.",
    subtitle: "Scroll to step inside the local AI safety pipeline.",
    window: [-0.01, 0.0, 0.11, 0.14],
    midpoint: 0.04,
  },
  {
    id: 1,
    code: "01",
    shortName: "PRIVACY MESH",
    label: "01 · ZERO-VIDEO PRIVACY",
    headline: "Raw video never leaves the browser.",
    subtitle: "Only anonymous facial and posture coordinates exist—never recorded, never uploaded.",
    window: [0.15, 0.18, 0.27, 0.3],
    midpoint: 0.225,
  },
  {
    id: 2,
    code: "02",
    shortName: "PHONE GUARD",
    label: "02 · SMART FALSE-ALARM GUARD",
    headline: "Knows the difference between scrolling and collapsing.",
    subtitle: "Tracks eye closure and head pitch together so normal phone use stays safe.",
    window: [0.31, 0.34, 0.44, 0.48],
    midpoint: 0.395,
  },
  {
    id: 3,
    code: "03",
    shortName: "SYNCOPE TRIGGER",
    label: "03 · 2-SECOND SYNCOPE TRIGGER",
    headline: "Silent fainting caught in under 2 seconds.",
    subtitle: "Sustained closed eyes paired with a sudden slump escalates immediately to Code Blue.",
    window: [0.49, 0.52, 0.62, 0.66],
    midpoint: 0.575,
  },
  {
    id: 4,
    code: "04",
    shortName: "COORDINATED TRIAGE",
    label: "04 · COORDINATED TRIAGE",
    headline: "From silent alert to bedside care in seconds.",
    subtitle: "Drafts structured SBAR handoffs and synchronizes frontdesk and mobile nurse queues in real time.",
    window: [0.67, 0.7, 0.81, 0.84],
    midpoint: 0.8,
  },
  {
    id: 5,
    code: "05",
    shortName: "ALWAYS WATCHING",
    label: "05 · ALWAYS WATCHING, ZERO INTRUSION",
    headline: "This is what WatchGuard monitors—so no collapse goes unseen.",
    subtitle: "Continuous local safety telemetry running silently behind every waiting room seat.",
    window: [0.85, 0.89, 1.01, 1.02],
    midpoint: 0.94,
  },
];

const CORRIDOR_NODES = [
  { id: "node-0", x: 0.0, label: "EDGE CAMERA", sub: "SEAT A4 NODE", threshold: 0.69 },
  { id: "node-1", x: 3.6, label: "GEMINI SBAR", sub: "STRUCTURED HANDOFF", threshold: 0.73 },
  { id: "node-2", x: 7.2, label: "FRONTDESK NURSE", sub: "INSTANT VERIFY", threshold: 0.77 },
  { id: "node-3", x: 10.8, label: "DOCTOR BAY", sub: "< 30s SLA ARRIVAL", threshold: 0.8 },
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic chapter opacity envelope — guarantees zero overlapping copy between chapters */
function chapterOpacity(
  p: number,
  start: number,
  fadeInEnd: number,
  fadeOutStart: number,
  end: number,
): number {
  if (p < start || p > end) return 0;
  if (p < fadeInEnd) return smoothstep(start, fadeInEnd, p);
  if (p <= fadeOutStart) return 1;
  return 1 - smoothstep(fadeOutStart, end, p);
}

/** Deterministic vertical slide offset (12px -> 0px -> -8px) paired with chapterOpacity */
function chapterTranslateY(
  p: number,
  start: number,
  fadeInEnd: number,
  fadeOutStart: number,
  end: number,
): number {
  if (p <= fadeInEnd) {
    return THREE.MathUtils.lerp(12, 0, smoothstep(start, fadeInEnd, p));
  }
  if (p >= fadeOutStart) {
    return THREE.MathUtils.lerp(0, -8, smoothstep(fadeOutStart, end, p));
  }
  return 0;
}

function activeChapterForProgress(p: number): number {
  if (p < 0.145) return 0;
  if (p < 0.305) return 1;
  if (p < 0.485) return 2;
  if (p < 0.665) return 3;
  if (p < 0.845) return 4;
  return 5;
}

/** Crisp solid-core dot sprite texture for high-contrast particles (32x32 compact sprite) */
function createGlowDotTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const s = 32;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.58, "rgba(255,255,255,0.98)");
  grad.addColorStop(0.8, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG so the 3D dot-matrix & landmark constellation never flicker */
function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Procedural MediaPipe-style 3D facial landmark constellation + seated silhouette targets */
function buildCoalesceParticleBuffers(count: number) {
  const rand = seededRandom(202604);
  const startPositions = new Float32Array(count * 3);
  const targetPositions = new Float32Array(count * 3);

  // Starting state: crisp 8x8 architectural dot-matrix grid floating behind aperture
  const cols = 8;
  const rows = 8;
  for (let i = 0; i < count; i++) {
    const gx = (i % cols) - (cols - 1) / 2;
    const gy = (Math.floor(i / cols) % rows) - (rows - 1) / 2;
    const gz = Math.floor(i / (cols * rows));
    startPositions[i * 3] = gx * 0.92 + (rand() - 0.5) * 0.14;
    startPositions[i * 3 + 1] = 1.45 + gy * 0.42 + (rand() - 0.5) * 0.1;
    startPositions[i * 3 + 2] = 2.6 - gz * 1.4 + (rand() - 0.5) * 0.25;
  }

  // Target state: seated patient silhouette (torso, shoulders, arms, legs, & head halo) around [0, 0..1.7, 0]
  for (let i = 0; i < count; i++) {
    const u = i / count;
    let tx = 0;
    let ty = 0.8;
    let tz = 0;
    if (u < 0.34) {
      // Head & face constellation shell centered around [0, 1.38, 0.02]
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      tx = Math.sin(phi) * Math.cos(theta) * 0.16;
      ty = 1.38 + Math.cos(phi) * 0.2;
      tz = 0.02 + Math.sin(phi) * Math.sin(theta) * 0.17;
    } else if (u < 0.7) {
      // Torso & shoulders cylinder shell
      const ang = rand() * Math.PI * 2;
      const h = rand();
      const rad = 0.18 + h * 0.07;
      tx = Math.cos(ang) * rad;
      ty = 0.62 + h * 0.56;
      tz = -0.02 + Math.sin(ang) * (rad * 0.65);
    } else {
      // Seated thighs & shins contour
      const side = rand() > 0.5 ? 1 : -1;
      const legT = rand();
      if (legT < 0.5) {
        tx = side * (0.12 + (rand() - 0.5) * 0.06);
        ty = 0.52 + (rand() - 0.5) * 0.08;
        tz = 0.04 + (legT * 2) * 0.38;
      } else {
        tx = side * (0.12 + (rand() - 0.5) * 0.06);
        ty = 0.52 - ((legT - 0.5) * 2) * 0.48;
        tz = 0.42 + (rand() - 0.5) * 0.07;
      }
    }
    targetPositions[i * 3] = tx;
    targetPositions[i * 3 + 1] = ty;
    targetPositions[i * 3 + 2] = tz;
  }

  return { startPositions, targetPositions };
}

/** Build anatomical 3D facial mesh lines & landmarks (in headGroup local space) */
function createFacialMeshGroup(
  lineMat: THREE.LineBasicMaterial,
  dotMat: THREE.PointsMaterial,
) {
  const group = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  const segCoords: number[] = [];

  const pushLoop = (loop: [number, number, number][], closed = true) => {
    for (let i = 0; i < loop.length; i++) {
      pts.push(new THREE.Vector3(...loop[i]));
      const next = i + 1 < loop.length ? loop[i + 1] : closed ? loop[0] : null;
      if (next) {
        segCoords.push(...loop[i], ...next);
      }
    }
  };

  // Face oval contour (16 MediaPipe-style jaw/forehead landmarks)
  const oval: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * 0.145;
    const y = 0.16 + Math.sin(a) * 0.185;
    const z = 0.125 + Math.cos(Math.abs(x) * 6.5) * 0.035;
    oval.push([x, y, z]);
  }
  pushLoop(oval, true);

  // Left & Right eye landmark loops
  [-0.062, 0.062].forEach((ex) => {
    const eye: [number, number, number][] = [
      [ex - 0.028, 0.195, 0.162],
      [ex, 0.21, 0.172],
      [ex + 0.028, 0.195, 0.162],
      [ex, 0.18, 0.17],
    ];
    pushLoop(eye, true);

    // Eyebrow arc
    pushLoop(
      [
        [ex - 0.034, 0.232, 0.16],
        [ex, 0.244, 0.17],
        [ex + 0.034, 0.232, 0.16],
      ],
      false,
    );
  });

  // Nose bridge & mouth contour
  pushLoop(
    [
      [0, 0.215, 0.175],
      [0, 0.155, 0.195],
      [-0.02, 0.14, 0.182],
      [0.02, 0.14, 0.182],
    ],
    false,
  );
  pushLoop(
    [
      [-0.044, 0.088, 0.168],
      [0, 0.098, 0.18],
      [0.044, 0.088, 0.168],
      [0, 0.075, 0.176],
    ],
    true,
  );

  // Vertical cranial meridian & cheek triangulations for authentic blueprint mesh feel
  pushLoop(
    [
      [0, 0.345, 0.125],
      [0, 0.26, 0.165],
      [0, 0.215, 0.175],
    ],
    false,
  );
  pushLoop(
    [
      [-0.14, 0.16, 0.125],
      [-0.062, 0.18, 0.17],
      [0, 0.155, 0.195],
      [0.062, 0.18, 0.17],
      [0.14, 0.16, 0.125],
    ],
    false,
  );

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(segCoords, 3));
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  const ptCoords = new Float32Array(pts.length * 3);
  pts.forEach((v, i) => {
    ptCoords[i * 3] = v.x;
    ptCoords[i * 3 + 1] = v.y;
    ptCoords[i * 3 + 2] = v.z;
  });
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute("position", new THREE.BufferAttribute(ptCoords, 3));
  group.add(new THREE.Points(ptGeo, dotMat));

  return { group, geometries: [lineGeo, ptGeo] };
}

/** Crisp geometric eye-aspect-ratio (EAR) bracket around one eye */
function createEyeBracket(mat: THREE.LineBasicMaterial) {
  const hw = 0.044;
  const hh = 0.026;
  const t = 0.012;
  const coords = [
    // Top-left corner
    -hw, hh - t, 0, -hw, hh, 0, -hw, hh, 0, -hw + t, hh, 0,
    // Top-right corner
    hw - t, hh, 0, hw, hh, 0, hw, hh, 0, hw, hh - t, 0,
    // Bottom-left corner
    -hw, -hh + t, 0, -hw, -hh, 0, -hw, -hh, 0, -hw + t, -hh, 0,
    // Bottom-right corner
    hw - t, -hh, 0, hw, -hh, 0, hw, -hh, 0, hw, -hh + t, 0,
    // Center vertical EAR caliper bar
    0, -hh * 0.72, 0, 0, hh * 0.72, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
  return { mesh: new THREE.LineSegments(geo, mat), geometry: geo };
}

/** Accessible reduced-motion fallback view (Bright Clinical White Theme) */
function ReducedMotionScrollGuide({ onSkip }: { onSkip: () => void }) {
  const [idx, setIdx] = useState(0);
  const ch = CHAPTERS[idx];
  return (
    <section
      id="how-it-works"
      className="relative border-y border-slate-200 bg-white py-20 text-slate-900"
    >
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-sky-700">
            {ch.label}
          </span>
          <button
            onClick={onSkip}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] font-semibold text-slate-600 hover:border-sky-400 hover:text-sky-700"
          >
            Skip Guide ↓
          </button>
        </div>
        <h2 className="mt-4 max-w-2xl font-display text-3xl font-bold text-slate-900 sm:text-4xl">
          {ch.headline}
        </h2>
        <p className="mt-2 max-w-xl text-sm text-slate-600">{ch.subtitle}</p>

        <div className="mt-6 flex flex-wrap gap-2">
          {CHAPTERS.map((c) => (
            <button
              key={c.id}
              onClick={() => setIdx(c.id)}
              className={`rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                c.id === idx
                  ? "border-sky-500 bg-sky-50 text-sky-800"
                  : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-slate-900"
              }`}
            >
              {c.code} · {c.shortName}
            </button>
          ))}
        </div>

        {idx === 5 && (
          <Link
            href="/dashboard"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-sky-700"
          >
            Launch Command Center
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </section>
  );
}

export default function ClinicalScrollGuide() {
  const trackRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const scrollCueRef = useRef<HTMLDivElement>(null);
  const chapterDomRefs = useRef<(HTMLDivElement | null)[]>([]);
  const microTagRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const faintMetricsRef = useRef<HTMLSpanElement>(null);

  const [activeChapter, setActiveChapter] = useState(0);
  const [noWebGL, setNoWebGL] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const scrollToChapter = useCallback((midpoint: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const trackTopDoc = window.scrollY + rect.top;
    const scrollable = Math.max(1, rect.height - window.innerHeight);
    window.scrollTo({
      top: trackTopDoc + midpoint * scrollable,
      behavior: "smooth",
    });
  }, []);

  const skipGuide = useCallback(() => {
    const target = document.getElementById("impact") ?? document.getElementById("capabilities");
    if (target) {
      target.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const track = trackRef.current;
    if (track) {
      const rect = track.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.bottom, behavior: "smooth" });
    }
  }, []);

  // Main Three.js Guided Scroll Engine (paused via IntersectionObserver with 200px margin)
  useEffect(() => {
    if (reducedMotion || noWebGL || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const host = canvasHostRef.current;
    const track = trackRef.current;
    if (!host || !track) return;

    // 1. Renderer, Scene & Camera (Opaque WebGL surface + locked 1.0 DPR for silky 60 FPS!)
    let renderer: THREE.WebGLRenderer;
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2", { antialias: true, alpha: false, stencil: false, powerPreference: "high-performance" });
      if (!context) {
        setNoWebGL(true);
        return;
      }
      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        antialias: true,
        alpha: false,
        stencil: false,
        powerPreference: "high-performance",
      });
    } catch {
      setNoWebGL(true);
      return;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F4F8FC");
    // Ultra-light horizon fog only so midground/corridor 3D elements stay 100% crisp on white
    scene.fog = new THREE.FogExp2("#F4F8FC", 0.008);

    const camera = new THREE.PerspectiveCamera(
      42,
      (host.clientWidth || window.innerWidth) / Math.max(1, host.clientHeight || window.innerHeight),
      0.1,
      90,
    );

    const disposablesGeo: THREE.BufferGeometry[] = [];
    const disposablesMat: THREE.Material[] = [];
    const disposablesTex: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposablesGeo.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposablesMat.push(m);
      return m;
    };

    const glowTex = createGlowDotTexture();
    if (glowTex) disposablesTex.push(glowTex);

    // 2. Lightweight Clinical Blueprint Floor Grid (24x24 lines)
    const gridHelper = new THREE.GridHelper(36, 24, 0xbfdbfe, 0xe2e8f0);
    gridHelper.position.set(5.4, 0, 0);
    const gridMat = gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.55;
    scene.add(gridHelper);

    // Crisp Clinical Blueprint Seat Pad at [0, 0.01, 0] with subtle tinted base fill
    const seatFrameGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.38, 0.04, 1.28)));
    const seatFrameMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0.92 }),
    );
    const seatFrame = new THREE.LineSegments(seatFrameGeo, seatFrameMat);
    seatFrame.position.set(0, 0.02, 0.08);
    scene.add(seatFrame);

    const seatFillGeo = trackGeo(new THREE.PlaneGeometry(1.36, 1.26));
    const seatFillMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const seatFill = new THREE.Mesh(seatFillGeo, seatFillMat);
    seatFill.rotation.x = -Math.PI / 2;
    seatFill.position.set(0, 0.012, 0.08);
    scene.add(seatFill);

    // 3. Chapter 00: Wall-Camera Aperture Frame at z = 6.4 (Camera flies straight through it!)
    const apertureGroup = new THREE.Group();
    apertureGroup.position.set(0, 1.32, 6.4);
    const apOuterGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.8, 2.3, 0.14)));
    const apOuterMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0.96 }),
    );
    apertureGroup.add(new THREE.LineSegments(apOuterGeo, apOuterMat));

    const apInnerGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.45, 1.98, 0.04)));
    const apInnerMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.85 }),
    );
    apertureGroup.add(new THREE.LineSegments(apInnerGeo, apInnerMat));

    const apLensGeo = trackGeo(new THREE.RingGeometry(0.6, 0.68, 28));
    const apLensMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0369a1,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
    );
    apertureGroup.add(new THREE.Mesh(apLensGeo, apLensMat));

    const apGlassGeo = trackGeo(new THREE.PlaneGeometry(3.42, 1.96));
    const apGlassMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    apertureGroup.add(new THREE.Mesh(apGlassGeo, apGlassMat));
    scene.add(apertureGroup);

    // 4. Ultra-Light Coalescing 3D Dot-Matrix -> Seated Silhouette (ONLY 64 particles!)
    const PARTICLE_COUNT = 64;
    const { startPositions, targetPositions } = buildCoalesceParticleBuffers(PARTICLE_COUNT);
    const livePositions = new Float32Array(startPositions);
    const cloudGeo = trackGeo(new THREE.BufferGeometry());
    const cloudPosAttr = new THREE.BufferAttribute(livePositions, 3);
    cloudGeo.setAttribute("position", cloudPosAttr);
    const cloudMat = trackMat(
      new THREE.PointsMaterial({
        color: 0x0369a1,
        size: 0.095,
        map: glowTex ?? undefined,
        transparent: true,
        opacity: 0.9,
        alphaTest: 0.04,
        depthWrite: false,
      }),
    );
    const dotCloud = new THREE.Points(cloudGeo, cloudMat);
    scene.add(dotCloud);

    // 5. Procedural Articulated Wireframe Patient + Facial Constellation (Chapters 01 - 05)
    const patientRoot = new THREE.Group();
    const skeletonMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0 }),
    );
    const jointMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0 }),
    );
    const bodyShellMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const faceDotMat = trackMat(
      new THREE.PointsMaterial({
        color: 0x0c4a6e,
        size: 0.056,
        map: glowTex ?? undefined,
        transparent: true,
        opacity: 0,
        alphaTest: 0.04,
        depthWrite: false,
      }),
    );

    // Lower body seated skeletal wireframe
    const lowerSegs = [
      -0.14, 0.56, 0.0, 0.14, 0.56, 0.0, // pelvis
      -0.14, 0.56, 0.0, -0.14, 0.52, 0.42, // left thigh
      0.14, 0.56, 0.0, 0.14, 0.52, 0.42, // right thigh
      -0.14, 0.52, 0.42, -0.14, 0.04, 0.46, // left shin
      0.14, 0.52, 0.42, 0.14, 0.04, 0.46, // right shin
    ];
    const lowerGeo = trackGeo(new THREE.BufferGeometry());
    lowerGeo.setAttribute("position", new THREE.Float32BufferAttribute(lowerSegs, 3));
    patientRoot.add(new THREE.LineSegments(lowerGeo, skeletonMat));

    // Articulated upper body group (pivots at hips y = 0.56 for slump & tilt!)
    const upperGroup = new THREE.Group();
    upperGroup.position.set(0, 0.56, 0);
    patientRoot.add(upperGroup);

    const torsoSegs = [
      0, 0, 0, 0, 0.58, 0, // spine
      -0.23, 0.54, 0, 0.23, 0.54, 0, // shoulders
      -0.14, 0, 0, -0.23, 0.54, 0, // left rib cage
      0.14, 0, 0, 0.23, 0.54, 0, // right rib cage
      -0.19, 0.28, 0.08, 0.19, 0.28, 0.08, // chest cross-brace
    ];
    const torsoGeo = trackGeo(new THREE.BufferGeometry());
    torsoGeo.setAttribute("position", new THREE.Float32BufferAttribute(torsoSegs, 3));
    upperGroup.add(new THREE.LineSegments(torsoGeo, skeletonMat));

    // Left & Right articulated arm wireframes
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.23, 0.54, 0);
    const armGeoL = trackGeo(new THREE.BufferGeometry());
    armGeoL.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0, -0.04, -0.26, 0.08, -0.04, -0.26, 0.08, 0.12, -0.3, 0.34], 3),
    );
    leftArmGroup.add(new THREE.LineSegments(armGeoL, skeletonMat));
    upperGroup.add(leftArmGroup);

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.23, 0.54, 0);
    const armGeoR = trackGeo(new THREE.BufferGeometry());
    armGeoR.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0, 0.04, -0.26, 0.08, 0.04, -0.26, 0.08, -0.12, -0.3, 0.34], 3),
    );
    rightArmGroup.add(new THREE.LineSegments(armGeoR, skeletonMat));
    upperGroup.add(rightArmGroup);

    // Key skeletal joint orbs (shoulders, elbows, hands, spine) + subtle translucent torso core for clear form on white
    const torsoCoreGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.14, 0.54, 14));
    const torsoCore = new THREE.Mesh(torsoCoreGeo, bodyShellMat);
    torsoCore.position.set(0, 0.27, 0);
    upperGroup.add(torsoCore);

    const jointSphereGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 8));
    [
      [0, 0.58, 0],
      [-0.23, 0.54, 0],
      [0.23, 0.54, 0],
      [0, 0.28, 0],
      [-0.14, 0, 0],
      [0.14, 0, 0],
    ].forEach(([jx, jy, jz]) => {
      const m = new THREE.Mesh(jointSphereGeo, jointMat);
      m.position.set(jx, jy, jz);
      upperGroup.add(m);
    });

    // Articulated Head Group with MediaPipe Facial Constellation & EAR Eye Brackets
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.64, 0.02);
    upperGroup.add(headGroup);

    const headCoreGeo = trackGeo(new THREE.SphereGeometry(0.145, 16, 14));
    const headCore = new THREE.Mesh(headCoreGeo, bodyShellMat);
    headCore.position.set(0, 0.16, 0.01);
    headCore.scale.set(0.95, 1.15, 1.0);
    headGroup.add(headCore);

    const { group: faceMesh, geometries: faceGeos } = createFacialMeshGroup(skeletonMat, faceDotMat);
    faceGeos.forEach(trackGeo);
    headGroup.add(faceMesh);

    // Crisp Clinical Sky/Crimson EAR Eye Brackets
    const earBracketMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0 }),
    );
    const leftEyeBracket = createEyeBracket(earBracketMat);
    trackGeo(leftEyeBracket.geometry);
    leftEyeBracket.mesh.position.set(-0.062, 0.195, 0.195);
    headGroup.add(leftEyeBracket.mesh);

    const rightEyeBracket = createEyeBracket(earBracketMat);
    trackGeo(rightEyeBracket.geometry);
    rightEyeBracket.mesh.position.set(0.062, 0.195, 0.195);
    headGroup.add(rightEyeBracket.mesh);

    // Glowing Wireframe Smartphone Prop + Emerald Phone-Glance Vector Arc (Chapter 02)
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(0, 0.26, 0.42);
    phoneGroup.rotation.set(-0.72, 0, 0);
    const phoneEdgeGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.14, 0.24, 0.015)));
    const phoneEdgeMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x059669, transparent: true, opacity: 0 }),
    );
    phoneGroup.add(new THREE.LineSegments(phoneEdgeGeo, phoneEdgeMat));
    const phoneScreenGeo = trackGeo(new THREE.PlaneGeometry(0.12, 0.21));
    const phoneScreenMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    phoneGroup.add(new THREE.Mesh(phoneScreenGeo, phoneScreenMat));
    upperGroup.add(phoneGroup);

    const gazeCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.78, 0.24),
      new THREE.Vector3(0, 0.62, 0.46),
      new THREE.Vector3(0, 0.3, 0.43),
    );
    const gazeGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(gazeCurve.getPoints(28)));
    const gazeMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x059669, transparent: true, opacity: 0 }),
    );
    const gazeLine = new THREE.Line(gazeGeo, gazeMat);
    upperGroup.add(gazeLine);

    scene.add(patientRoot);

    // 6. Chapter 01 Privacy Scan Plane (Sweeps cleanly top -> bottom)
    const scanRingGeo = trackGeo(new THREE.RingGeometry(0.46, 0.52, 24));
    const scanRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
    scanRing.rotation.x = -Math.PI / 2;
    scene.add(scanRing);

    // 7. Chapter 03 Concentric 3D Floor Shockwave Rings (100% deterministic from progress)
    const shockRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
    const shockGeo = trackGeo(new THREE.RingGeometry(0.4, 0.5, 28));
    for (let i = 0; i < 4; i++) {
      const mat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xdc2626,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(shockGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.03 + i * 0.004, 0.05);
      scene.add(mesh);
      shockRings.push({ mesh, mat, phase: i * 0.25 });
    }

    // 8. Chapter 04: 4-Node 3D Telemetry Corridor + Streaming Energy Particles
    const corridorGroup = new THREE.Group();
    const nodeObjects: {
      group: THREE.Group;
      coreMat: THREE.MeshBasicMaterial;
      ringMat: THREE.MeshBasicMaterial;
      wireMat: THREE.LineBasicMaterial;
      threshold: number;
    }[] = [];

    const octGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 0));
    const octWireGeo = trackGeo(new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.48, 0)));
    const nodeRingGeo = trackGeo(new THREE.RingGeometry(0.58, 0.64, 24));

    CORRIDOR_NODES.forEach((n, idx) => {
      const grp = new THREE.Group();
      grp.position.set(n.x, 1.05, -0.35);

      const coreMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: idx === 3 ? 0x10b981 : 0x0284c7,
          transparent: true,
          opacity: 0,
        }),
      );
      const wireMat = trackMat(
        new THREE.LineBasicMaterial({
          color: idx === 3 ? 0x059669 : 0x0369a1,
          transparent: true,
          opacity: 0,
        }),
      );
      const ringMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: idx === 3 ? 0x059669 : 0x0284c7,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );

      if (idx > 0) {
        grp.add(new THREE.Mesh(octGeo, coreMat));
        grp.add(new THREE.LineSegments(octWireGeo, wireMat));
      }
      const floorRing = new THREE.Mesh(nodeRingGeo, ringMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.set(0, -1.01, 0);
      grp.add(floorRing);

      corridorGroup.add(grp);
      nodeObjects.push({ group: grp, coreMat, ringMat, wireMat, threshold: n.threshold });
    });

    // Glowing Curved Telemetry Conduits linking Node 0 -> 1 -> 2 -> 3
    const corridorCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.02, -0.25),
      new THREE.Vector3(1.8, 1.36, -0.35),
      new THREE.Vector3(3.6, 1.05, -0.35),
      new THREE.Vector3(5.4, 1.38, -0.35),
      new THREE.Vector3(7.2, 1.05, -0.35),
      new THREE.Vector3(9.0, 1.36, -0.35),
      new THREE.Vector3(10.8, 1.05, -0.35),
    ]);
    const conduitPts = corridorCurve.getPoints(96);
    const conduitGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(conduitPts));
    const conduitMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0 }),
    );
    corridorGroup.add(new THREE.Line(conduitGeo, conduitMat));

    // Energy Stream Particles gliding deterministically along the corridor spline (ONLY 14 pulses!)
    const STREAM_COUNT = 14;
    const streamPositions = new Float32Array(STREAM_COUNT * 3);
    const streamGeo = trackGeo(new THREE.BufferGeometry());
    const streamAttr = new THREE.BufferAttribute(streamPositions, 3);
    streamGeo.setAttribute("position", streamAttr);
    const streamMat = trackMat(
      new THREE.PointsMaterial({
        color: 0xdc2626,
        size: 0.18,
        map: glowTex ?? undefined,
        transparent: true,
        opacity: 0,
        alphaTest: 0.04,
        depthWrite: false,
      }),
    );
    corridorGroup.add(new THREE.Points(streamGeo, streamMat));
    scene.add(corridorGroup);

    // 9. Chapter 05: Clean Symmetrical Architectural Pull-Back Framing Ring
    const pullRingGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(10.2, 5.2, 0.08)));
    const pullRingMat = trackMat(
      new THREE.LineBasicMaterial({ color: 0x0369a1, transparent: true, opacity: 0 }),
    );
    const pullFrame = new THREE.LineSegments(pullRingGeo, pullRingMat);
    pullFrame.position.set(5.4, 2.35, 9.6);
    scene.add(pullFrame);

    // 10. STRICT CAMERA SPLINE CONTRACT (Two synchronized CatmullRomCurve3 splines, ZERO OrbitControls)
    const cameraPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.34, 12.0), // 00: Facing aperture frame
      new THREE.Vector3(0.25, 1.44, 4.4), // 00->01: Passed straight through aperture
      new THREE.Vector3(1.95, 1.74, 3.95), // 01: 3/4 establishing shot (patient centered-right away from left text)
      new THREE.Vector3(1.28, 1.46, 2.35), // 02: Close-up on head, EAR brackets & phone
      new THREE.Vector3(-1.45, 1.42, 4.35), // 03: Dramatic angle on sideways slump + concentric floor shockwaves
      new THREE.Vector3(4.6, 2.35, 11.4), // 04a: Sweeping right along 4-node telemetry corridor
      new THREE.Vector3(5.8, 2.45, 11.8), // 04b: All 4 nodes (EDGE CAMERA -> DOCTOR BAY) cleanly in frame
      new THREE.Vector3(5.4, 3.6, 16.2), // 05: Symmetrical pull-back through framing ring
    ]);

    const cameraTargetCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.24, 0.0), // 00
      new THREE.Vector3(-0.45, 1.14, 0.0), // 00->01
      new THREE.Vector3(-0.72, 1.06, 0.05), // 01: Shifts patient cleanly into unobstructed center-right
      new THREE.Vector3(-0.46, 1.18, 0.22), // 02: Head + phone centered cleanly right of copy
      new THREE.Vector3(-0.78, 0.96, 0.0), // 03: Slumped patient + full shockwave rings right of copy
      new THREE.Vector3(4.8, 1.28, -0.35), // 04a
      new THREE.Vector3(5.4, 1.28, -0.35), // 04b: Centers all 4 nodes cleanly below top-left copy
      new THREE.Vector3(5.3, 1.05, -0.25), // 05: Balanced wide symmetrical framing
    ]);

    // Precompute SEPARATE cumulative arc-length u arrays for BOTH curves so pos & lookAt stay 100% synchronized!
    const segCount = cameraPosCurve.points.length - 1;
    const posArcs = cameraPosCurve.getLengths(segCount);
    const posTotal = posArcs[posArcs.length - 1] || 1;
    const posWaypointU = posArcs.map((len) => len / posTotal);

    const tgtArcs = cameraTargetCurve.getLengths(segCount);
    const tgtTotal = tgtArcs[tgtArcs.length - 1] || 1;
    const tgtWaypointU = tgtArcs.map((len) => len / tgtTotal);

    const waypointProgress = [0.0, 0.13, 0.24, 0.4, 0.58, 0.72, 0.82, 1.0];

    const mapProgressToU = (p: number, uTable: number[]): number => {
      const cp = clamp01(p);
      for (let i = 0; i < waypointProgress.length - 1; i++) {
        const p0 = waypointProgress[i];
        const p1 = waypointProgress[i + 1];
        if (cp <= p1) {
          const localT = (cp - p0) / Math.max(0.0001, p1 - p0);
          return THREE.MathUtils.lerp(uTable[i], uTable[i + 1], localT);
        }
      }
      return 1;
    };

    const tempVec = new THREE.Vector3();
    const colorCyan = new THREE.Color(0x0369a1);
    const colorMint = new THREE.Color(0x047857);
    const colorCrimson = new THREE.Color(0xdc2626);
    const scratchColor = new THREE.Color();

    // Pre-sample corridor spline into a flat LUT (zero getPointAt binary search & zero GC per frame!)
    const LUT_SAMPLES = 128;
    const corridorLut = new Float32Array((LUT_SAMPLES + 1) * 3);
    for (let i = 0; i <= LUT_SAMPLES; i++) {
      const pt = corridorCurve.getPointAt(i / LUT_SAMPLES);
      corridorLut[i * 3] = pt.x;
      corridorLut[i * 3 + 1] = pt.y;
      corridorLut[i * 3 + 2] = pt.z;
    }

    // Pre-allocated 3D world tag anchors (zero new THREE.Vector3 allocations per frame!)
    const tagPrivacyPos = new THREE.Vector3(0.05, 1.92, 0);
    const tagPhonePos = new THREE.Vector3(0.12, 1.02, 0.52);
    const tagFaintPos = new THREE.Vector3(0.18, 1.88, 0.05);
    const tagAssistedPos = new THREE.Vector3(7.4, 2.35, -0.25);
    const corridorTagPositions = CORRIDOR_NODES.map(
      (n) => new THREE.Vector3(n.x, 0.25, 0.35),
    );
    const camPosScratch = new THREE.Vector3();
    const camTgtScratch = new THREE.Vector3();

    // Cached layout metrics updated strictly on mount & resize (zero forced reflow inside rAF!)
    let cachedTrackTopDoc = 0;
    let cachedScrollable = 1;
    let cachedVw = host.clientWidth || window.innerWidth;
    let cachedVh = host.clientHeight || window.innerHeight;

    const measureLayout = () => {
      const rect = track.getBoundingClientRect();
      cachedTrackTopDoc = window.scrollY + rect.top;
      cachedScrollable = Math.max(1, rect.height - window.innerHeight);
      cachedVw = host.clientWidth || window.innerWidth;
      cachedVh = host.clientHeight || window.innerHeight;
    };
    measureLayout();

    let targetProgress = 0;
    let currentProgress = 0;
    let lastCoalesce = -1;
    let lastChapterIdx = 0;
    let lastFaintText = "";
    const chapterHidden = CHAPTERS.map((_, i) => i !== 0);
    const tagHidden: Record<string, boolean> = {};
    let inView = false;
    let needsRender = true;
    let rafId: number | null = null;
    const clock = new THREE.Clock();

    const readTargetProgressFast = () => {
      targetProgress = clamp01((window.scrollY - cachedTrackTopDoc) / cachedScrollable);
    };

    const projectOverlayTag = (
      key: string,
      worldPos: THREE.Vector3,
      opacity: number,
      w: number,
      h: number,
    ) => {
      const el = microTagRefs.current[key];
      if (!el) return;
      if (opacity <= 0.01) {
        if (!tagHidden[key]) {
          tagHidden[key] = true;
          el.style.opacity = "0";
          el.style.visibility = "hidden";
        }
        return;
      }
      tempVec.copy(worldPos).project(camera);
      if (tempVec.z < -1 || tempVec.z > 1) {
        if (!tagHidden[key]) {
          tagHidden[key] = true;
          el.style.opacity = "0";
          el.style.visibility = "hidden";
        }
        return;
      }
      const sx = (tempVec.x * 0.5 + 0.5) * w;
      const sy = (-tempVec.y * 0.5 + 0.5) * h;
      if (tagHidden[key] !== false) {
        tagHidden[key] = false;
        el.style.visibility = "visible";
      }
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    };

    const renderFrame = () => {
      if (!inView || document.hidden) {
        rafId = null;
        return;
      }

      readTargetProgressFast();

      // Snappy frame-rate-independent lerp (0.14 feel at 60 FPS — immediate, non-sluggish response!)
      const dt = Math.min(clock.getDelta(), 0.05);
      const diff = targetProgress - currentProgress;
      const settling = Math.abs(diff) > 0.0005;

      if (!settling && !needsRender) {
        // Sleep rAF completely when scrolled position has settled (0% idle GPU/CPU!)
        rafId = null;
        return;
      }

      if (settling) {
        const alpha = 1 - Math.pow(1 - 0.14, dt * 60);
        currentProgress += diff * alpha;
      } else {
        currentProgress = targetProgress;
      }
      needsRender = false;

      const p = currentProgress;
      const uPos = mapProgressToU(p, posWaypointU);
      const uTgt = mapProgressToU(p, tgtWaypointU);

      // Strict spline camera contract (zero Vector3 allocation via scratch vectors)
      cameraPosCurve.getPointAt(uPos, camPosScratch);
      cameraTargetCurve.getPointAt(uTgt, camTgtScratch);
      camera.position.copy(camPosScratch);
      camera.lookAt(camTgtScratch);

      // --- Chapter 00: Aperture Frame Dissolve ---
      const apFade = 1 - smoothstep(0.09, 0.15, p);
      apOuterMat.opacity = 0.96 * apFade;
      apInnerMat.opacity = 0.82 * apFade;
      apLensMat.opacity = 0.78 * apFade;
      apGlassMat.opacity = 0.11 * apFade;
      apertureGroup.visible = apFade > 0.01;

      // --- Chapter 00 -> 01: Dot-Matrix Coalesce into Wireframe Patient (skip uploads when off) ---
      const coalesce = smoothstep(0.06, 0.2, p);
      const cloudOpacity =
        smoothstep(0.01, 0.07, p) * (1 - smoothstep(0.24, 0.34, p) * 0.65);
      cloudMat.opacity = 0.92 * cloudOpacity;
      dotCloud.visible = cloudOpacity > 0.01;
      if (dotCloud.visible && Math.abs(coalesce - lastCoalesce) > 0.001) {
        lastCoalesce = coalesce;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const ix = i * 3;
          livePositions[ix] = THREE.MathUtils.lerp(startPositions[ix], targetPositions[ix], coalesce);
          livePositions[ix + 1] = THREE.MathUtils.lerp(
            startPositions[ix + 1],
            targetPositions[ix + 1],
            coalesce,
          );
          livePositions[ix + 2] = THREE.MathUtils.lerp(
            startPositions[ix + 2],
            targetPositions[ix + 2],
            coalesce,
          );
        }
        cloudPosAttr.needsUpdate = true;
      }

      // Patient Wireframe Visibility & Privacy Scan Ring (Chapter 01)
      const wireFade = smoothstep(0.08, 0.17, p);
      skeletonMat.opacity = 0.96 * wireFade;
      jointMat.opacity = 1.0 * wireFade;
      bodyShellMat.opacity = 0.16 * wireFade;
      faceDotMat.opacity = 0.98 * wireFade;

      const scanAlpha = chapterOpacity(p, 0.15, 0.18, 0.26, 0.29);
      scanRingMat.opacity = scanAlpha * 0.85;
      scanRing.position.y = THREE.MathUtils.lerp(2.05, 0.08, smoothstep(0.15, 0.29, p));
      scanRing.visible = scanAlpha > 0.01;

      // --- Chapter 02: Smart Eye & Phone Guard ---
      const earAlpha = smoothstep(0.28, 0.33, p) * (1 - smoothstep(0.65, 0.71, p));
      earBracketMat.opacity = earAlpha * 1.0;

      const phoneLook = chapterOpacity(p, 0.33, 0.37, 0.44, 0.48);
      phoneEdgeMat.opacity = phoneLook * 1.0;
      phoneScreenMat.opacity = phoneLook * 0.38;
      gazeMat.opacity = phoneLook * 0.96;
      phoneGroup.visible = phoneLook > 0.01;
      gazeLine.visible = phoneLook > 0.01;

      // --- Chapter 03: 2-Second Faint Slump & Concentric Shockwaves ---
      const slumpIn = smoothstep(0.48, 0.55, p);
      const slumpResolve = smoothstep(0.84, 0.93, p);
      const slump = slumpIn * (1 - slumpResolve);

      // Deterministic Articulated Posture (Phone Lookdown -> Sideways Slump -> Calm Assisted)
      upperGroup.rotation.z = -0.38 * slump;
      upperGroup.rotation.x = 0.06 * phoneLook + 0.28 * slump;
      headGroup.rotation.z = -0.44 * slump;
      headGroup.rotation.x = 0.34 * phoneLook + 0.3 * slump;
      leftArmGroup.rotation.x = -0.25 * phoneLook + 0.18 * slump;
      rightArmGroup.rotation.x = -0.25 * phoneLook - 0.12 * slump;

      // Eye bracket vertical compression (open EAR 0.31 -> closed EAR 0.09)
      const eyeOpenScale = THREE.MathUtils.lerp(1.0, 0.2, slump);
      leftEyeBracket.mesh.scale.set(1, eyeOpenScale, 1);
      rightEyeBracket.mesh.scale.set(1, eyeOpenScale, 1);

      // Dynamic Clinical Color Shift: Deep Clinical Sky -> Vivid Crimson during Faint -> Calm Emerald in Ch 05
      const alertHeat = smoothstep(0.5, 0.56, p) * (1 - smoothstep(0.83, 0.91, p));
      const calmResolve = smoothstep(0.86, 0.95, p);
      scratchColor.copy(colorCyan).lerp(colorCrimson, alertHeat).lerp(colorMint, calmResolve * 0.65);
      skeletonMat.color.copy(scratchColor);
      jointMat.color.copy(scratchColor);
      bodyShellMat.color.copy(scratchColor);
      earBracketMat.color.copy(alertHeat > 0.3 ? colorCrimson : colorCyan);
      seatFrameMat.color.copy(scratchColor);
      seatFillMat.color.copy(scratchColor);

      // Concentric Floor Shockwave Rings (100% deterministic from scrubbed p)
      const shockWindow = chapterOpacity(p, 0.51, 0.54, 0.65, 0.72);
      const shockTravel = (p - 0.5) * 9.5;
      shockRings.forEach((ring) => {
        const wave = ((shockTravel + ring.phase) % 1 + 1) % 1;
        const sc = 0.9 + wave * 4.4;
        ring.mesh.scale.set(sc, sc, 1);
        ring.mat.opacity = shockWindow * (1 - wave) * 0.94;
        ring.mesh.visible = shockWindow > 0.01;
      });

      // Live Scrubbed Telemetry Readout for Chapter 03 ONLY (zero textContent layout reflow outside Ch 03!)
      if (faintMetricsRef.current && p >= 0.49 && p <= 0.66) {
        const tiltVal = THREE.MathUtils.lerp(4.2, 36.4, slumpIn).toFixed(1);
        const earVal = THREE.MathUtils.lerp(0.31, 0.09, slumpIn).toFixed(2);
        const trigVal = THREE.MathUtils.lerp(0.2, 2.0, smoothstep(0.5, 0.57, p)).toFixed(1);
        const nextText = `TILT ${tiltVal}° · EAR ${earVal} · TRIGGER ${trigVal}s`;
        if (nextText !== lastFaintText) {
          lastFaintText = nextText;
          faintMetricsRef.current.textContent = nextText;
        }
      }

      // --- Chapter 04: 4-Node 3D Telemetry Corridor & Energy Stream ---
      const corrVis = smoothstep(0.64, 0.69, p);
      conduitMat.opacity = corrVis * 0.88;
      streamMat.opacity = corrVis * 0.98;
      streamMat.color.copy(colorCrimson).lerp(colorCyan, smoothstep(0.76, 0.9, p));

      corridorGroup.visible = corrVis > 0.01;
      if (corrVis > 0.01) {
        const flowOffset = (p - 0.64) * 3.2;
        for (let i = 0; i < STREAM_COUNT; i++) {
          const tStream = ((i / STREAM_COUNT + flowOffset) % 1 + 1) % 1;
          const lutIdx = Math.min(LUT_SAMPLES, Math.round(tStream * LUT_SAMPLES)) * 3;
          streamPositions[i * 3] = corridorLut[lutIdx];
          streamPositions[i * 3 + 1] =
            corridorLut[lutIdx + 1] + Math.sin(i * 1.7 + p * 20) * 0.04;
          streamPositions[i * 3 + 2] = corridorLut[lutIdx + 2];
        }
        streamAttr.needsUpdate = true;
      }

      nodeObjects.forEach((n, idx) => {
        const lit = smoothstep(n.threshold - 0.03, n.threshold + 0.02, p);
        // Clear, high-contrast standby visibility on white so all 4 pipeline nodes are always legible
        n.coreMat.opacity = corrVis * (0.48 + lit * 0.44);
        n.wireMat.opacity = corrVis * (0.64 + lit * 0.34);
        n.ringMat.opacity = corrVis * (0.45 + lit * 0.5);
        const s = 0.88 + lit * 0.22;
        n.group.scale.set(s, s, s);
        n.group.rotation.y = p * 4.5 + idx * 0.8;
      });

      // --- Chapter 05: Pull-Back Framing Ring ---
      const pullFade = smoothstep(0.84, 0.92, p);
      pullRingMat.opacity = pullFade * 0.78;
      pullFrame.visible = pullFade > 0.01;

      // Render 3D Frame
      renderer.render(scene, camera);

      // --- Direct DOM HUD Updates (Zero React setState at 60 FPS!) ---
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      if (scrollCueRef.current) {
        const cueOp = 1 - smoothstep(0.02, 0.06, p);
        scrollCueRef.current.style.opacity = cueOp.toFixed(3);
      }

      // Deterministic Chapter Copy Opacity + Visibility + TranslateY (skip DOM writes on hidden chapters!)
      for (let i = 0; i < CHAPTERS.length; i++) {
        const el = chapterDomRefs.current[i];
        if (!el) continue;
        const [st, fi, fo, en] = CHAPTERS[i].window;
        const op = chapterOpacity(p, st, fi, fo, en);
        if (op <= 0.01) {
          if (!chapterHidden[i]) {
            chapterHidden[i] = true;
            el.style.opacity = "0";
            el.style.visibility = "hidden";
            el.style.pointerEvents = "none";
          }
          continue;
        }
        if (chapterHidden[i]) {
          chapterHidden[i] = false;
          el.style.visibility = "visible";
        }
        const ty = chapterTranslateY(p, st, fi, fo, en);
        el.style.opacity = op.toFixed(3);
        el.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0)`;
        el.style.pointerEvents = op > 0.5 && i === 5 ? "auto" : "none";
      }

      // Projected 3D Micro-Tags using cached viewport dimensions & pre-allocated Vector3s (zero reflow/GC!)
      const vw = cachedVw;
      const vh = cachedVh;
      projectOverlayTag("tag-privacy", tagPrivacyPos, chapterOpacity(p, 0.16, 0.19, 0.26, 0.29), vw, vh);
      projectOverlayTag("tag-phone", tagPhonePos, chapterOpacity(p, 0.34, 0.37, 0.44, 0.47), vw, vh);
      projectOverlayTag("tag-faint", tagFaintPos, chapterOpacity(p, 0.51, 0.54, 0.62, 0.65), vw, vh);

      const corrTagOp = chapterOpacity(p, 0.67, 0.7, 0.82, 0.85);
      for (let i = 0; i < CORRIDOR_NODES.length; i++) {
        const n = CORRIDOR_NODES[i];
        const lit = smoothstep(n.threshold - 0.03, n.threshold, p);
        const litOp = corrTagOp * (0.62 + 0.38 * lit);
        projectOverlayTag(n.id, corridorTagPositions[i], litOp, vw, vh);
      }

      projectOverlayTag("tag-assisted", tagAssistedPos, smoothstep(0.88, 0.93, p), vw, vh);

      // Only notify React state when discrete chapter index (0..5) changes
      const nextIdx = activeChapterForProgress(p);
      if (nextIdx !== lastChapterIdx) {
        lastChapterIdx = nextIdx;
        setActiveChapter(nextIdx);
      }

      // Continue rAF only while lerping toward targetProgress
      if (Math.abs(targetProgress - currentProgress) > 0.0005) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = null;
      }
    };

    const wakeLoop = () => {
      if (!inView || document.hidden) return;
      needsRender = true;
      if (rafId === null) {
        clock.getDelta();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const onScroll = () => {
      if (!inView) return;
      readTargetProgressFast();
      wakeLoop();
    };

    // Strict Mutual-Exclusion WebGL Gate (rootMargin: 0px) — NEVER renders simultaneously with 3D Hospital!
    const unsubOwner = subscribeWebGLOwner((owner) => {
      const active = owner === "guide";
      inView = active;
      if (active) {
        measureLayout();
        readTargetProgressFast();
        currentProgress = targetProgress;
        wakeLoop();
      } else {
        stopLoop();
      }
    });

    const io = new IntersectionObserver(
      ([entry]) => {
        reportWebGLVisibility("guide", entry.isIntersecting ? entry.intersectionRatio : 0);
      },
      { rootMargin: "0px", threshold: [0, 0.05, 0.25, 0.5, 0.75, 1] },
    );
    io.observe(track);

    // Initialize chapter DOM visibility once so non-active chapters never ghost before first frame
    for (let i = 0; i < CHAPTERS.length; i++) {
      const el = chapterDomRefs.current[i];
      if (!el) continue;
      el.style.opacity = i === 0 ? "1" : "0";
      el.style.visibility = i === 0 ? "visible" : "hidden";
    }

    const onResize = () => {
      measureLayout();
      camera.aspect = cachedVw / Math.max(1, cachedVh);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(cachedVw, cachedVh);
      wakeLoop();
    };

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else if (inView) wakeLoop();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopLoop();
      unsubOwner();
      io.disconnect();
      reportWebGLVisibility("guide", 0);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
      gridHelper.geometry.dispose();
      (gridHelper.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion, noWebGL]);

  if (reducedMotion || noWebGL) {
    return <ReducedMotionScrollGuide onSkip={skipGuide} />;
  }

  const currentMeta = CHAPTERS[activeChapter] ?? CHAPTERS[0];

  return (
    <section
      id="how-it-works"
      ref={trackRef}
      aria-label="Inside WatchGuard Vision 6-Chapter Guided Scroll"
      className="relative h-[600vh] w-full border-y border-slate-200 bg-[#F4F8FC] text-slate-900"
    >
      {/* Sticky 100vh Opaque Bright Clinical Blueprint Stage (Zero alpha-blending over CSS gradients!) */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#F4F8FC]">
        {/* Three.js Canvas Host */}
        <div ref={canvasHostRef} className="absolute inset-0 h-full w-full" />

        {/* Projected 3D Spatial Micro-Tags (Crisp frosted clinical pills on white, driven via refs at 60 FPS) */}
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          <div
            ref={(el) => {
              microTagRefs.current["tag-privacy"] = el;
            }}
            className="invisible absolute left-0 top-0 whitespace-nowrap rounded-full border border-sky-300 bg-white/95 px-3 py-1 font-mono text-[10px] font-bold tracking-[0.12em] text-sky-800 opacity-0 shadow-md will-change-transform"
          >
            0 BYTES VIDEO · LANDMARKS ONLY
          </div>

          <div
            ref={(el) => {
              microTagRefs.current["tag-phone"] = el;
            }}
            className="invisible absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50/96 px-3 py-1 font-mono text-[10px] font-bold tracking-[0.1em] text-emerald-800 opacity-0 shadow-md will-change-transform"
          >
            <ShieldCheck className="h-3 w-3 text-emerald-600" />
            <span>PHONE LOOKDOWN · FILTERED SAFE</span>
          </div>

          <div
            ref={(el) => {
              microTagRefs.current["tag-faint"] = el;
            }}
            className="invisible absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50/96 px-3.5 py-1 font-mono text-[10.5px] font-bold tabular-nums tracking-[0.08em] text-rose-800 opacity-0 shadow-md will-change-transform"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
            <span ref={faintMetricsRef}>TILT 36.4° · EAR 0.09 · TRIGGER 2.0s</span>
          </div>

          {CORRIDOR_NODES.map((n, i) => (
            <div
              key={n.id}
              ref={(el) => {
                microTagRefs.current[n.id] = el;
              }}
              className={`invisible absolute left-0 top-0 whitespace-nowrap rounded-xl border bg-white/95 px-2.5 py-1 text-center opacity-0 shadow-md will-change-transform ${
                i === 3 ? "border-emerald-300" : "border-sky-200"
              }`}
            >
              <div
                className={`font-mono text-[10px] font-bold tracking-[0.1em] ${
                  i === 3 ? "text-emerald-700" : "text-sky-700"
                }`}
              >
                {n.label}
              </div>
              <div className="font-mono text-[8.5px] font-medium text-slate-500">{n.sub}</div>
            </div>
          ))}

          <div
            ref={(el) => {
              microTagRefs.current["tag-assisted"] = el;
            }}
            className="invisible absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50/95 px-3.5 py-1 font-mono text-[10.5px] font-bold tracking-[0.12em] text-emerald-800 opacity-0 shadow-md will-change-transform"
          >
            <Eye className="h-3.5 w-3.5 text-sky-600" />
            <span>PATIENT ASSISTED · SLA MET</span>
          </div>
        </div>

        {/* 1. Top Clinical Progress Rail + 6 Clickable Milestone Dots (offset below sticky 56px navbar) */}
        <div className="absolute left-0 right-0 top-14 z-30 px-4 pt-4 sm:px-8">
          <div className="mx-auto max-w-[1280px]">
            <div className="relative h-[2px] w-full bg-slate-200">
              <div
                ref={progressBarRef}
                style={{ transform: "scaleX(0)" }}
                className="h-full w-full origin-left bg-gradient-to-r from-sky-600 via-violet-500 to-emerald-500 will-change-transform"
              />
              {/* 6 Clickable Milestone Dots */}
              <div className="absolute inset-0 flex items-center justify-between">
                {CHAPTERS.map((ch) => {
                  const isCurrent = activeChapter === ch.id;
                  const isPassed = activeChapter > ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => scrollToChapter(ch.midpoint)}
                      title={`Jump to ${ch.code} · ${ch.shortName}`}
                      aria-label={`Jump to chapter ${ch.code}: ${ch.shortName}`}
                      className="group relative -my-2 flex items-center justify-center p-2"
                    >
                      <span
                        className={`block rounded-full transition-all duration-200 ${
                          isCurrent
                            ? "h-2.5 w-2.5 bg-sky-600 shadow-sm ring-4 ring-sky-500/20"
                            : isPassed
                              ? "h-2 w-2 bg-sky-400 group-hover:scale-125"
                              : "h-1.5 w-1.5 bg-slate-300 group-hover:scale-125 group-hover:bg-slate-500"
                        }`}
                      />
                      <span
                        className={`pointer-events-none absolute -top-6 hidden whitespace-nowrap rounded-md border border-slate-200 bg-white/96 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-700 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 sm:block ${
                          ch.id === 0
                            ? "left-0"
                            : ch.id === CHAPTERS.length - 1
                              ? "right-0"
                              : "left-1/2 -translate-x-1/2"
                        }`}
                      >
                        {ch.code} · {ch.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Top-Right Monospace Chapter Counter */}
            <div className="mt-3 flex items-center justify-end">
              <div className="rounded-full border border-slate-200 bg-white/95 px-3 py-1 font-mono text-[10.5px] font-semibold tabular-nums tracking-[0.12em] text-slate-600 shadow-xs">
                <span className="font-bold text-sky-700">{currentMeta.code}</span>
                <span className="mx-1 text-slate-300">/</span>
                <span>05</span>
                <span className="mx-2 text-slate-300">·</span>
                <span className="text-slate-800">{currentMeta.shortName}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Top-Left Restrained Chapter Copy Container (Zero overlapping copy) */}
        <div className="pointer-events-none absolute inset-x-0 top-28 z-20 px-5 sm:top-32 sm:px-8">
          <div className="relative mx-auto max-w-[1280px]">
            {CHAPTERS.map((ch, idx) => (
              <div
                key={ch.id}
                ref={(el) => {
                  chapterDomRefs.current[idx] = el;
                }}
                className="invisible absolute left-0 top-0 max-w-md opacity-0 will-change-transform sm:max-w-lg"
              >
                <div
                  className={`inline-flex items-center gap-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] ${
                    ch.id === 3
                      ? "text-rose-600"
                      : ch.id === 2
                        ? "text-emerald-700"
                        : "text-sky-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      ch.id === 3 ? "bg-rose-600" : ch.id === 2 ? "bg-emerald-500" : "bg-sky-600"
                    }`}
                  />
                  {ch.label}
                </div>
                <h2 className="mt-2.5 font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                  {ch.headline}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {ch.subtitle}
                </p>

                {ch.id === 5 && (
                  <div className="mt-5">
                    <Link
                      href="/dashboard"
                      className="btn-primary inline-flex items-center gap-2 !rounded-full !px-5 !py-2.5 text-xs font-bold shadow-md"
                    >
                      <span>Launch Command Center</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Subtle Bottom Scroll Cue (Visible only during 0.00 - 0.06) */}
        <div
          ref={scrollCueRef}
          style={{ opacity: 1 }}
          className="pointer-events-none absolute bottom-7 left-1/2 z-20 -translate-x-1/2"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 font-mono text-[10.5px] font-semibold tracking-[0.12em] text-slate-600 shadow-sm">
            <span>Scroll to explore</span>
            <ArrowDown className="h-3 w-3 text-sky-600" />
          </div>
        </div>

        {/* 4. Bottom-Right Quiet Escape Hatch */}
        <button
          type="button"
          onClick={skipGuide}
          className="absolute bottom-6 right-5 z-30 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 font-mono text-[10.5px] font-semibold text-slate-600 shadow-sm transition-colors hover:border-sky-400 hover:text-sky-700 sm:right-8"
        >
          <span>Skip Guide</span>
          <ArrowDown className="h-3 w-3" />
        </button>
      </div>
    </section>
  );
}
