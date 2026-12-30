import * as THREE from "three";

/**
 * Lightweight Procedural Architectural Texture Factory
 * ----------------------------------------------------
 * - Zero external network requests (100% bundled & offline-safe).
 * - Paints tiny 128x128 / 256x256 tileable HTMLCanvasElements ONCE in a module-level
 *   cache (~6 ms total startup cost, ~2.5 MB GPU VRAM total).
 * - Creates fresh THREE.CanvasTexture wrappers per WebGL mount so textures safely
 *   dispose on unmount and never clash across separate Canvas contexts.
 * - Uses single albedo `map` baking (subtle grout, grain, seams, highlights) with
 *   ZERO extra draw calls, ZERO extra triangles, and ZERO heavy PBR multi-map lag.
 */

const canvasCache = new Map<string, HTMLCanvasElement>();

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getOrPaintCanvas(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  const cached = canvasCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  draw(ctx, width, height);
  canvasCache.set(key, canvas);
  return canvas;
}

function makeTexture(
  canvas: HTMLCanvasElement | undefined,
  repeatX = 1,
  repeatY = 1,
  clampY = false,
  isLinear = false,
): THREE.CanvasTexture | undefined {
  if (!canvas) return undefined;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX === 1 && clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 2;
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* -------------------------------------------------------------------------- */
/* 1. Campus Exterior Textures (Subtly muted so warm interior pops as hero)   */
/* -------------------------------------------------------------------------- */

/** Calm desaturated hospital park grass so the brightly lit interior remains the focal point */
export function createGrassTexture(repeatX = 24, repeatY = 24): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("grass-v2", 256, 256, (ctx, w, h) => {
    const rand = seededRand(101);
    ctx.fillStyle = "#C5D4C6";
    ctx.fillRect(0, 0, w, h);

    // Subtle mowed lawn bands
    ctx.fillStyle = "rgba(130, 162, 136, 0.14)";
    ctx.fillRect(0, 0, w / 2, h);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(w / 2, 0, w / 2, h);

    // Soft organic meadow patches
    for (let i = 0; i < 36; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 12 + rand() * 26;
      ctx.fillStyle = rand() > 0.5 ? "rgba(105, 138, 112, 0.08)" : "rgba(226, 238, 224, 0.10)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine grass stippling
    for (let i = 0; i < 820; i++) {
      const x = Math.floor(rand() * w);
      const y = Math.floor(rand() * h);
      const v = rand();
      ctx.fillStyle =
        v < 0.45
          ? "rgba(86, 118, 92, 0.14)"
          : v < 0.8
            ? "rgba(120, 152, 126, 0.12)"
            : "rgba(238, 246, 236, 0.18)";
      ctx.fillRect(x, y, 2, 3);
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Fine mineral aggregate asphalt for driveways, parking bays & intersections */
export function createAsphaltTexture(repeatX = 6, repeatY = 2): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("asphalt-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(202);
    ctx.fillStyle = "#4F5D70";
    ctx.fillRect(0, 0, w, h);

    // Subtle surface weathering variation
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.028)" : "rgba(15,23,42,0.05)";
      ctx.fillRect(rand() * w, rand() * h, 18 + rand() * 44, 14 + rand() * 34);
    }

    // Mineral aggregate grit
    for (let i = 0; i < 1600; i++) {
      const x = Math.floor(rand() * w);
      const y = Math.floor(rand() * h);
      const light = rand() > 0.45;
      ctx.fillStyle = light ? "rgba(226, 232, 240, 0.11)" : "rgba(15, 23, 42, 0.16)";
      ctx.fillRect(x, y, 2, 2);
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Architectural precast stone / concrete sidewalk pavers with hairline grout seams */
export function createConcretePaverTexture(
  repeatX = 9,
  repeatY = 7,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("paver-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(303);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(0, 0, w, h);

    const grid = 4;
    const cell = w / grid;
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const shade = (rand() - 0.5) * 14;
        const r = Math.round(227 + shade);
        const g = Math.round(233 + shade);
        const b = Math.round(241 + shade);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * cell + 1, gy * cell + 1, cell - 2, cell - 2);

        // Subtle sunlit top-left bevel highlight
        ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
        ctx.fillRect(gx * cell + 1, gy * cell + 1, cell - 2, 2);
      }
    }

    // Fine stone aggregate grain
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(100,116,139,0.09)" : "rgba(255,255,255,0.22)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Crisp architectural paver seams
    ctx.strokeStyle = "rgba(100, 116, 139, 0.30)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= grid; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Dappled leafy foliage texture (white-balanced so InstancedMesh per-tree colors tint cleanly) */
export function createFoliageTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("foliage-v1", 128, 128, (ctx, w, h) => {
    const rand = seededRand(404);
    ctx.fillStyle = "#E8F5E9";
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 240; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 3 + rand() * 7;
      const bright = rand();
      ctx.fillStyle =
        bright > 0.65
          ? "rgba(255, 255, 255, 0.35)"
          : bright > 0.25
            ? "rgba(180, 218, 185, 0.35)"
            : "rgba(95, 135, 102, 0.28)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return makeTexture(canvas, 2, 2);
}

/** Vertical fibrous bark texture for campus tree trunks */
export function createBarkTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("bark-v1", 128, 128, (ctx, w, h) => {
    const rand = seededRand(405);
    ctx.fillStyle = "#8C6B4E";
    ctx.fillRect(0, 0, w, h);

    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(58, 38, 22, 0.24)" : "rgba(186, 152, 118, 0.18)";
      ctx.fillRect(x, 0, 2 + Math.floor(rand() * 3), h);
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = "rgba(48, 32, 18, 0.22)";
      ctx.fillRect(rand() * w, rand() * h, 2, 10 + rand() * 20);
    }
  });
  return makeTexture(canvas, 2, 2);
}

/* -------------------------------------------------------------------------- */
/* 2. Hospital Building & Interior Architectural Textures                     */
/* -------------------------------------------------------------------------- */

/** Modern precast architectural Alucobond / limestone cladding panels for hospital walls */
export function createFacadeCladdingTexture(
  repeatX = 5,
  repeatY = 2,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("cladding-v2", 256, 256, (ctx, w, h) => {
    const rand = seededRand(505);
    ctx.fillStyle = "#E6EDF5";
    ctx.fillRect(0, 0, w, h);

    // Clearly readable architectural precast composite panels (2x4 staggered bond)
    const cols = 2;
    const rows = 4;
    const pw = w / cols;
    const ph = h / rows;

    for (let r = 0; r < rows; r++) {
      const xOffset = (r % 2) * (pw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const px = c * pw + xOffset;
        const py = r * ph;
        const tone = Math.round((rand() - 0.5) * 18);
        const baseR = Math.min(252, Math.max(218, 236 + tone));
        const baseG = Math.min(254, Math.max(224, 241 + tone));
        const baseB = Math.min(255, Math.max(232, 247 + tone));

        // Vertical soft architectural gradient per panel
        const grad = ctx.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, `rgb(${Math.min(255, baseR + 8)}, ${Math.min(255, baseG + 8)}, ${Math.min(255, baseB + 6)})`);
        grad.addColorStop(1, `rgb(${baseR - 8}, ${baseG - 7}, ${baseB - 5})`);
        ctx.fillStyle = grad;
        ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

        // Top sunlit bevel & bottom shadow bevel
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx.fillRect(px + 2, py + 2, pw - 4, 2.5);
        ctx.fillStyle = "rgba(100, 116, 139, 0.22)";
        ctx.fillRect(px + 2, py + ph - 4, pw - 4, 2);

        // Subtle recessed fastener pins near panel corners
        ctx.fillStyle = "rgba(100, 116, 139, 0.35)";
        ctx.fillRect(px + 8, py + 8, 2.5, 2.5);
        ctx.fillRect(px + pw - 11, py + 8, 2.5, 2.5);
        ctx.fillRect(px + 8, py + ph - 11, 2.5, 2.5);
        ctx.fillRect(px + pw - 11, py + ph - 11, 2.5, 2.5);
      }
    }

    // Crisp matte architectural limestone/composite grain
    for (let i = 0; i < 950; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(71, 85, 105, 0.11)" : "rgba(255, 255, 255, 0.28)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Deep architectural panel reveal joints (clearly legible under daylight!)
    ctx.strokeStyle = "rgba(71, 85, 105, 0.52)";
    ctx.lineWidth = 2.5;
    for (let r = 0; r <= rows; r++) {
      const y = r * ph;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      if (r < rows) {
        const xOffset = (r % 2) * (pw * 0.5);
        for (let c = 0; c <= cols; c++) {
          const x = (c * pw + xOffset) % w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + ph);
          ctx.stroke();
        }
      }
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Commercial architectural concrete/TPO roof deck with legible expansion pavers & aggregate */
export function createRoofMembraneTexture(
  repeatX = 6,
  repeatY = 4,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("roof-v2", 256, 256, (ctx, w, h) => {
    const rand = seededRand(606);
    ctx.fillStyle = "#DCE4EE";
    ctx.fillRect(0, 0, w, h);

    // 4x4 concrete roof ballast / walkway pavers
    const grid = 4;
    const cell = w / grid;
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const shade = Math.round((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${216 + shade}, ${225 + shade}, ${235 + shade})`;
        ctx.fillRect(gx * cell + 2, gy * cell + 2, cell - 4, cell - 4);
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.fillRect(gx * cell + 2, gy * cell + 2, cell - 4, 2);
      }
    }

    // Fine mineral roof ballast grain
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(71, 85, 105, 0.14)" : "rgba(255, 255, 255, 0.30)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Crisp waterproof membrane / expansion joint grid
    ctx.strokeStyle = "rgba(71, 85, 105, 0.42)";
    ctx.lineWidth = 2.2;
    for (let i = 0; i <= grid; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Warm architectural oak slats with rich wood fibers & deep slat reveal grooves */
export function createOakWoodTexture(repeatX = 2, repeatY = 1): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("oak-v2", 256, 256, (ctx, w, h) => {
    const rand = seededRand(707);
    ctx.fillStyle = "#CFA06E";
    ctx.fillRect(0, 0, w, h);

    const slats = 8;
    const sw = w / slats;
    for (let s = 0; s < slats; s++) {
      const tone = Math.round((rand() - 0.5) * 22);
      ctx.fillStyle = `rgb(${208 + tone}, ${160 + Math.round(tone * 0.8)}, ${110 + Math.round(tone * 0.6)})`;
      ctx.fillRect(s * sw + 2, 0, sw - 4, h);

      // Vertical organic wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gx = s * sw + 3 + rand() * (sw - 6);
        ctx.fillStyle = rand() > 0.4 ? "rgba(96, 56, 22, 0.22)" : "rgba(255, 238, 212, 0.22)";
        ctx.fillRect(gx, 0, 1.5 + rand(), h);
      }

      // Crisp dark shadow groove between slats
      ctx.fillStyle = "rgba(72, 40, 16, 0.52)";
      ctx.fillRect(s * sw, 0, 3, h);
      ctx.fillStyle = "rgba(255, 244, 224, 0.34)";
      ctx.fillRect(s * sw + 3, 0, 1.5, h);
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Brushed architectural anodized steel / fluted column finish for hospital pillars & trims */
export function createBrushedMetalTexture(repeatX = 2, repeatY = 3): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("brushed-metal-v1", 128, 128, (ctx, w, h) => {
    const rand = seededRand(750);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#CBD5E1");
    grad.addColorStop(0.28, "#E8EEF5");
    grad.addColorStop(0.55, "#B8C6D6");
    grad.addColorStop(0.82, "#E2E8F0");
    grad.addColorStop(1, "#CBD5E1");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine brushed vertical streaks
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.25)" : "rgba(51,65,85,0.14)";
      ctx.fillRect(rand() * w, 0, 1.5, h);
    }

    // Crisp horizontal architectural ring seam
    ctx.fillStyle = "rgba(71, 85, 105, 0.42)";
    ctx.fillRect(0, h - 3, w, 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fillRect(0, h - 1, w, 1);
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Veined white architectural marble/quartz surface for Frontdesk reception desk */
export function createMarbleCounterTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("marble-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(780);
    ctx.fillStyle = "#F4F7FA";
    ctx.fillRect(0, 0, w, h);

    // Soft organic quartz clouds
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 18 + rand() * 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate diagonal marble veins
    for (let v = 0; v < 7; v++) {
      ctx.strokeStyle = v % 2 === 0 ? "rgba(100, 116, 139, 0.24)" : "rgba(148, 163, 184, 0.18)";
      ctx.lineWidth = 1.2 + rand() * 1.4;
      ctx.beginPath();
      let x = rand() * w;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step < 8; step++) {
        x += (rand() - 0.35) * 42;
        y += h / 8;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  return makeTexture(canvas, 2, 1);
}

/** Premium polished hospital terrazzo porcelain floor tile with crisp aggregate & grout */
export function createClinicalTerrazzoTexture(
  repeatX = 9,
  repeatY = 7,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("terrazzo-v2", 256, 256, (ctx, w, h) => {
    const rand = seededRand(808);
    ctx.fillStyle = "#EEF4FA";
    ctx.fillRect(0, 0, w, h);

    // Subtle alternating sheen across 2x2 porcelain tiles
    ctx.fillStyle = "rgba(203, 218, 236, 0.26)";
    ctx.fillRect(0, 0, w / 2, h / 2);
    ctx.fillRect(w / 2, h / 2, w / 2, h / 2);

    // Visible polished terrazzo mineral chips (slate, sky blue, warm quartz)
    for (let i = 0; i < 520; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const sz = 1.8 + rand() * 3.0;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.45
          ? "rgba(100, 116, 139, 0.24)"
          : pick < 0.75
            ? "rgba(14, 165, 233, 0.16)"
            : "rgba(255, 255, 255, 0.55)";
      ctx.fillRect(x, y, sz, sz);
    }

    // Subtle specular bevels along tile edges
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, w / 2 - 6, h / 2 - 6);
    ctx.strokeRect(w / 2 + 3, h / 2 + 3, w / 2 - 6, h / 2 - 6);

    // Crisp clinical grout seams
    ctx.strokeStyle = "#B8CADC";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Matching PBR Roughness Map for terrazzo/epoxy floor (glossy tile centers ~0.28, matte grout ~0.85) */
export function createTerrazzoRoughnessTexture(
  repeatX = 9,
  repeatY = 7,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("terrazzo-rough-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(809);
    // Mid-low roughness base (darker = glossier in Three.js roughnessMap)
    ctx.fillStyle = "#5C5C5C";
    ctx.fillRect(0, 0, w, h);

    // Subtle sheen variation across tiles
    ctx.fillStyle = "#686868";
    ctx.fillRect(0, 0, w / 2, h / 2);
    ctx.fillRect(w / 2, h / 2, w / 2, h / 2);

    // Fine micro-roughness variation across terrazzo flecks
    for (let i = 0; i < 280; i++) {
      ctx.fillStyle = rand() > 0.5 ? "#484848" : "#787878";
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }

    // Matte grout seams (bright = rough)
    ctx.strokeStyle = "#DCDCDC";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  });
  return makeTexture(canvas, repeatX, repeatY, false, true);
}

/** Soft radial Contact-Shadow AO disc texture (zero extra shadow passes, grounds furniture & characters) */
export function createContactShadowTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("contact-shadow-v1", 128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, w * 0.48);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.34)");
    grad.addColorStop(0.55, "rgba(15, 23, 42, 0.16)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
  return makeTexture(canvas, 1, 1, true);
}

/** Crisp directional clinical floor decal texture (e.g. "ZONE A · CARDIOLOGY PRIORITY" or "ER BAY →") */
export function createFloorDecalTexture(
  label: string,
  accentHex: string,
  bgHex = "#F8FAFC",
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas(`floor-decal-${label}-${accentHex}`, 512, 96, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);

    ctx.strokeStyle = `${accentHex}55`;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    ctx.fillStyle = "#0F172A";
    ctx.font = "800 30px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, w / 2, h / 2 + 1, w - 48);
  });
  return makeTexture(canvas, 1, 1, true);
}

/** Woven acoustic clinical carpet tile (white-balanced so zone tint color shines through) */
export function createZoneCarpetTexture(
  repeatX = 4,
  repeatY = 5,
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("carpet-v1", 128, 128, (ctx, w, h) => {
    const rand = seededRand(909);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, w, h);

    // Subtle woven textile cross-hatch
    ctx.fillStyle = "rgba(100, 116, 139, 0.08)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 4) {
      ctx.fillRect(x, 0, 1, h);
    }

    // Soft acoustic fiber speckles
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(148,163,184,0.10)" : "rgba(255,255,255,0.35)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Modular carpet tile seam
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Antimicrobial medical chair upholstery with stitched border & pebble grain */
export function createSeatFabricTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("seat-fabric-v1", 128, 128, (ctx, w, h) => {
    const rand = seededRand(1010);
    ctx.fillStyle = "#F5F9FF";
    ctx.fillRect(0, 0, w, h);

    // Soft center cushion highlight gradient
    const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.65);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.45)");
    grad.addColorStop(1, "rgba(148, 163, 184, 0.16)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Micro vinyl/fabric grain
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(100,116,139,0.08)" : "rgba(255,255,255,0.28)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Crisp double-stitched upholstery border seam
    ctx.strokeStyle = "rgba(100, 116, 139, 0.28)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.setLineDash([]);
  });
  return makeTexture(canvas, 1, 1);
}

/** Monocrystalline photovoltaic solar panel cell grid */
export function createSolarPanelTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("solar-v1", 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#1E3A5F");
    grad.addColorStop(0.5, "#172554");
    grad.addColorStop(1, "#0F294A");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sky sheen stripe
    ctx.fillStyle = "rgba(125, 211, 252, 0.14)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.7);
    ctx.lineTo(w * 0.45, 0);
    ctx.lineTo(w * 0.72, 0);
    ctx.lineTo(w * 0.18, h);
    ctx.closePath();
    ctx.fill();

    // Photovoltaic cell busbar grid
    ctx.strokeStyle = "rgba(186, 230, 253, 0.42)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Silver aluminum outer frame
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
  return makeTexture(canvas, 1, 1);
}

/** Slatted metallic rooftop HVAC mechanical louver texture */
export function createHvacVentTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("hvac-v1", 256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#CBD5E1";
    ctx.fillRect(0, 0, w, h);

    // Metallic casing border
    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    // Two intake louver bays
    [16, 136].forEach((bx) => {
      ctx.fillStyle = "#475569";
      ctx.fillRect(bx, 18, 104, 92);
      for (let y = 24; y < 106; y += 9) {
        ctx.fillStyle = "#94A3B8";
        ctx.fillRect(bx + 4, y, 96, 3);
        ctx.fillStyle = "#334155";
        ctx.fillRect(bx + 4, y + 3, 96, 2);
      }
    });
  });
  return makeTexture(canvas, 1, 1);
}

/** Live-looking miniature ECG + 8-seat telemetry monitor texture for Frontdesk screens */
export function createFrontdeskScreenTexture(variant: "ecg" | "grid"): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas(`desk-screen-${variant}-v1`, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, w, h);

    // Top status bar
    ctx.fillStyle = variant === "ecg" ? "#0284C7" : "#059669";
    ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 11px ui-monospace, monospace";
    ctx.fillText(variant === "ecg" ? "WATCHGUARD TELEMETRY · LIVE" : "WARD SEATS · 8 ACTIVE", 10, 14);

    if (variant === "ecg") {
      // Subtle monitor grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 22);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 32; y < h; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // Crisp cyan ECG pulse trace
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const pts: [number, number][] = [
        [8, 66], [42, 66], [52, 54], [60, 74], [68, 34], [76, 86], [84, 66],
        [128, 66], [138, 54], [146, 74], [154, 34], [162, 86], [170, 66], [248, 66],
      ];
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();

      // Secondary emerald respiration trace
      ctx.strokeStyle = "#34D399";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 8; x <= 248; x += 6) {
        const y = 104 + Math.sin(x * 0.08) * 10;
        if (x === 8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      // 8-seat mini status matrix
      const colors = ["#10B981", "#F59E0B", "#F97316", "#E11D48", "#10B981", "#10B981", "#10B981", "#10B981"];
      colors.forEach((col, i) => {
        const gx = 14 + (i % 4) * 58;
        const gy = 30 + Math.floor(i / 4) * 44;
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(gx, gy, 50, 36);
        ctx.fillStyle = col;
        ctx.fillRect(gx, gy, 50, 6);
        ctx.fillStyle = "#E2E8F0";
        ctx.font = "700 12px ui-monospace, monospace";
        ctx.fillText(i < 4 ? `A${i + 1}` : `B${i - 3}`, gx + 16, gy + 26);
      });
    }
  });
  return makeTexture(canvas, 1, 1);
}

/* -------------------------------------------------------------------------- */
/* 5. Architectural Sandstone, Urban Facades & Shimmering Fountain Water      */
/* -------------------------------------------------------------------------- */

/** Warm champagne-sandstone architectural cladding panels for 3-story hospital wings */
export function createSandstoneTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("sandstone-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(811);
    ctx.fillStyle = "#EAE0CF";
    ctx.fillRect(0, 0, w, h);

    // Subtle ashlar stone panel variation
    const rows = 4;
    const cols = 2;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = (rand() - 0.5) * 14;
        ctx.fillStyle = `rgb(${Math.round(234 + shade)},${Math.round(223 + shade)},${Math.round(205 + shade)})`;
        ctx.fillRect(c * cw + shift + 1, r * rh + 1, cw - 2, rh - 2);
      }
    }

    // Fine mineral sandstone flecks
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(161, 138, 108, 0.12)" : "rgba(255, 255, 255, 0.22)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Crisp recessed architectural reveal joints
    ctx.strokeStyle = "rgba(148, 128, 104, 0.34)";
    ctx.lineWidth = 1.5;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(w, r * rh);
      ctx.stroke();
    }
  });
  return makeTexture(canvas, repeatX, repeatY);
}

/** Running-bond terracotta/beige brickwork with inset clinic windows for urban annexes */
export function createBrickFacadeTexture(
  baseHex = "#C98D72",
  mortarHex = "#E7DDD2",
): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas(`brick-${baseHex}`, 256, 256, (ctx, w, h) => {
    const rand = seededRand(907);
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, w, h);

    const bh = 8;
    const bw = 20;
    for (let y = 0; y < h; y += bh) {
      const offset = ((y / bh) % 2) * (bw / 2);
      for (let x = -bw; x < w + bw; x += bw) {
        const delta = Math.round((rand() - 0.5) * 20);
        ctx.fillStyle = baseHex;
        ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
        if (delta !== 0) {
          ctx.fillStyle = delta > 0 ? "rgba(255,255,255,0.09)" : "rgba(30,20,15,0.11)";
          ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
        }
      }
    }

    // Recessed architectural windows with stone lintels & sills
    const cols = 4;
    const rows = 4;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = c * cw + 12;
        const wy = r * rh + 14;
        const ww = cw - 24;
        const wh = rh - 24;
        // Stone lintel & sill
        ctx.fillStyle = "#E5DDD0";
        ctx.fillRect(wx - 3, wy - 5, ww + 6, 5);
        ctx.fillRect(wx - 3, wy + wh, ww + 6, 4);
        // Deep window recess + glazing
        ctx.fillStyle = (r * 5 + c * 3) % 4 === 0 ? "#D8E9F5" : "#4A647A";
        ctx.fillRect(wx, wy, ww, wh);
        // Subtle sky reflection & mullion
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(wx + 2, wy + 2, ww * 0.35, wh * 0.45);
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      }
    }
  });
  return makeTexture(canvas, 1, 1);
}

/** Ribbed precast architectural concrete panels with ribbon windows */
export function createPrecastConcreteFacadeTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("precast-v1", 256, 256, (ctx, w, h) => {
    const rand = seededRand(919);
    ctx.fillStyle = "#D9E0E8";
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical precast ribbing
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? "rgba(255,255,255,0.18)" : "rgba(51,65,85,0.07)";
      ctx.fillRect(x, 0, 3, h);
    }
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.14)";
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }

    // Horizontal ribbon windows + floor slab bands
    const rows = 5;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = "#EFF3F8";
      ctx.fillRect(0, y, w, 12);
      ctx.fillStyle = "rgba(30,41,59,0.18)";
      ctx.fillRect(0, y + 12, w, 3);
      for (let c = 0; c < 6; c++) {
        const wx = c * (w / 6) + 4;
        const ww = w / 6 - 8;
        ctx.fillStyle = (r * 7 + c * 5) % 4 === 0 ? "#BAE6FD" : "#56758F";
        ctx.fillRect(wx, y + 16, ww, rh - 22);
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(wx + 2, y + 18, ww * 0.35, (rh - 24) * 0.4);
      }
    }
  });
  return makeTexture(canvas, 1, 1);
}

/** Warm limestone apartment facade with recessed balconies & railings */
export function createLimestoneApartmentTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("limestone-apt-v1", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#EAE3D5";
    ctx.fillRect(0, 0, w, h);

    const rows = 4;
    const cols = 3;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      // Crisp floor reveal ledge
      ctx.fillStyle = "#F5EFE6";
      ctx.fillRect(0, r * rh, w, 7);
      ctx.fillStyle = "rgba(100,85,70,0.18)";
      ctx.fillRect(0, r * rh + 7, w, 3);

      for (let c = 0; c < cols; c++) {
        const bx = c * cw + 10;
        const by = r * rh + 14;
        const bw = cw - 20;
        const bh = rh - 20;
        // Deep balcony recess
        ctx.fillStyle = "#5B6A79";
        ctx.fillRect(bx, by, bw, bh);
        // Interior glass door
        ctx.fillStyle = (r + c) % 3 === 0 ? "#E0F2FE" : "#7B9DB5";
        ctx.fillRect(bx + 8, by + 4, bw - 16, bh * 0.62);
        // Translucent frosted balcony balustrade + handrail
        ctx.fillStyle = "rgba(226,232,240,0.62)";
        ctx.fillRect(bx, by + bh * 0.58, bw, bh * 0.42);
        ctx.fillStyle = "#475569";
        ctx.fillRect(bx, by + bh * 0.56, bw, 3);
      }
    }
  });
  return makeTexture(canvas, 1, 1);
}

/** Mullioned reflective sky-blue glass office curtain-wall with varied interior depth */
export function createOfficeGlassFacadeTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("office-glass-v1", 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#89C9EC");
    grad.addColorStop(0.55, "#4E93BE");
    grad.addColorStop(1, "#2A5A7E");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const rows = 6;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      // Spandrel floor slab band
      ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
      ctx.fillRect(0, r * rh + rh - 10, w, 10);
      for (let c = 0; c < cols; c++) {
        if ((r * 11 + c * 7) % 5 === 0) {
          ctx.fillStyle = "rgba(254, 249, 195, 0.28)";
          ctx.fillRect(c * cw + 3, r * rh + 4, cw - 6, rh - 16);
        }
      }
    }

    // Diagonal sky reflection band
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.85);
    ctx.lineTo(w * 0.45, h * 0.85);
    ctx.lineTo(w, 0);
    ctx.lineTo(w * 0.55, 0);
    ctx.closePath();
    ctx.fill();

    // Brushed aluminum mullions
    ctx.fillStyle = "#CBD5E1";
    for (let c = 0; c <= cols; c++) ctx.fillRect(c * cw - 1, 0, 2.5, h);
    for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * rh - 1, w, 2.5);
  });
  return makeTexture(canvas, 1, 1);
}

/** Sunlit turquoise-cerulean animated water caustics texture for courtyard fountain */
export function createFountainWaterTexture(): THREE.CanvasTexture | undefined {
  const canvas = getOrPaintCanvas("fountain-water-v1", 256, 256, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "#BAE6FD");
    grad.addColorStop(0.45, "#38BDF8");
    grad.addColorStop(1, "#0284C7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Concentric ripple rings
    for (let r = 24; r < w / 2; r += 22) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sunlit specular sparkle arcs
    const rand = seededRand(991);
    for (let i = 0; i < 60; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 16 + rand() * 100;
      ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(ang) * dist, h / 2 + Math.sin(ang) * dist, 2 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return makeTexture(canvas, 1, 1);
}
