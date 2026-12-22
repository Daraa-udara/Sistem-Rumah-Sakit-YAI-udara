import * as T from "three";
import { Parts, white, red, frame, steel, dark, pi, floor, paint, sign, plant, random } from "./architecture";

const sand = "#f5d9b7",
  navy = "#142644",
  glow = "#ffe1a4";
function slab(
  b: Parts,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
  col = white,
) {
  const a = w / 2,
    k = d / 2,
    s = new T.Shape();
  s.moveTo(-a + r, -k);
  s.lineTo(a - r, -k);
  s.quadraticCurveTo(a, -k, a, -k + r);
  s.lineTo(a, k - r);
  s.quadraticCurveTo(a, k, a - r, k);
  s.lineTo(-a + r, k);
  s.quadraticCurveTo(-a, k, -a, k - r);
  s.lineTo(-a, -k + r);
  s.quadraticCurveTo(-a, -k, -a + r, -k);
  b.add(
    new T.ExtrudeGeometry(s, {
      depth: h,
      bevelSize: 0.028,
      bevelThickness: 0.022,
      bevelSegments: 2,
      curveSegments: 6,
    }),
    [x, y - h / 2, z],
    col,
    [1, 1, 1],
    floor,
  );
}
// Sky and the broken silhouette of reflected tree crowns. All rooms behind the panes are geometry.
function glazing(b: Parts) {
  b.texture(
    "reflections",
    paint(512, 256, (c) => {
      const rand = random(681);
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#6494bba8");
      g.addColorStop(0.46, "#6d9ab844");
      g.addColorStop(1, "#2937353a");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 18; i++) {
        const x = rand() * 512,
          y = 80 + rand() * 170;
        c.fillStyle = "#34372d3a";
        c.fillRect(x, y, 3, 256 - y);
        for (let j = 0; j < 183; j++) {
          c.fillStyle = ["#38463d17", "#68792a16", "#bec8701c"][j % 3];
          const a = rand() * pi * 2,
            r = rand() * 62;
          c.fillRect(x + r * Math.sin(a), y + 0.68 * r * Math.cos(a), rand() * 9, rand() * 5);
        }
      }
      for (let x = 0; x < 512; x += 64) {
        c.fillStyle = "#edf9ff32";
        c.fillRect(x, 0, 2, 256);
      }
    }),
    "glaze",
  );
}
function screen(b: Parts, x: number, y: number, z: number, width: number, height: number, n: number) {
  b.sheet([x, y, z], width, height, "reflections");
  for (let i = 0; i <= n; i++)
    b.box([x - width / 2 + (width * i) / n, y, z + 0.03], [0.075, height, 0.12], frame);
  for (const dy of [-height / 2, 0.31 * height, height / 2])
    b.box([x, y + dy, z + 0.035], [width, 0.065, 0.12], frame);
}
function stair(b: Parts) {
  const iron = "#535557",
    rail = "#a6a39e";
  for (const x of [15.15, 17.1]) for (const z of [-1.65, 3.25]) b.box([x, 3.7, z], [0.12, 7.45, 0.12], iron);
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 ? -1 : 1,
      x = 16.13 - dir * 0.51,
      y = i * 1.8;
    for (let j = 0; j < 11; j++) {
      b.box([x, y + ((j + 1) * 1.8) / 11, 0.8 + dir * (1.5 - j * 0.3)], [0.97, 0.066, 0.325], iron);
    }
    for (const sign of [-1, 1]) {
      const xx = x + sign * 0.46;
      for (const lift of [0, 0.58, 1])
        b.rod(
          [xx, y + lift, 0.8 + dir * 1.65],
          [xx, y + lift + 1.8, 0.8 - dir * 1.65],
          lift ? 0.029 : 0.078,
          rail,
        );
      for (let j = 0; j <= 3; j++)
        b.cyl([xx, y + 0.5 + j * 0.6, 0.8 + dir * (1.65 - j * 1.1)], 0.03, 1, rail);
    }
    const z = 0.8 - dir * 2.2;
    b.box([16.1, y + 1.77, z], [2.24, 0.14, 1.12], iron);
    for (let j = 0; j < 5; j++) {
      b.box([16.1, y + 2 + j * 0.2, z - dir * 0.53], [2.1, 0.036, 0.035], rail);
      b.box([17.1, y + 2 + j * 0.2, z], [0.04, 0.036, 1.1], rail);
    }
    b.cyl([17.1, y + 2.31, z - dir * 0.5], 0.04, 1.05, rail);
  }
}
function roof(b: Parts) {
  slab(b, 0, 10.83, -0.9, 30.75, 0.39, 13.8, 0.96);
  slab(b, 0, 11.04, -0.9, 30.15, 0.08, 13.2, 0.8, "#b3afab");
  slab(b, 0, 11.08, -0.9, 29.86, 0.06, 12.91, 0.69, "#a9a29b");
  // Rooftop photovoltaic arrays and screened air handling units
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++) {
      const x = -13.45 + i * 1.88,
        z = 4.33 - j * 1.84;
      b.box([x, 11.43, z], [1.88, 0.09, 1.82], "#cdc9be", "metal", [0.27, 0, 0]);
      b.sheet([x, 11.49, z], 1.79, 1.74, "solar", [-pi / 2 + 0.27, 0, 0]);
      b.box([x, 11.32, z - 0.81], [1.48, 0.48, 0.1], frame);
    }
  for (const x of [-11.6, -8.05]) {
    b.soft([x, 11.79, -2.47], [2.6, 1.31, 2.44], "#d1cfc6", 0.08);
    for (const dx of [-0.59, 0.59]) {
      b.cyl([x + dx, 12.48, -2.5], 0.52, 0.1, dark);
      for (const r of [0.2, 0.29, 0.38, 0.45, 0.51]) b.ring([x + dx, 12.54, -2.5], r, 0.016, steel);
    }
  }
  for (let i = 0; i < 9; i++) {
    for (const z of [-4.7, -0.25]) b.box([-9.85, 11.26 + i * 0.18, z], [8.35, 0.12, 0.12], frame);
    for (const x of [-14, -5.7]) b.box([x, 11.26 + i * 0.18, -2.47], [0.12, 0.12, 4.48], frame);
  }
  for (let i = 0; i < 6; i++)
    for (const z of [-4.7, -0.25]) b.box([-14 + i * 1.656, 11.94, z], [0.09, 1.69, 0.13], steel);
  b.box([9.63, 11.31, -0.72], [8.25, 0.45, 8.25], "#e6e2d9");
  b.box([9.63, 11.57, -0.72], [8.19, 0.1, 8.19], "#47474d");
  b.add(new T.RingGeometry(2.53, 2.87, 64), [9.63, 11.635, -0.72], "#ffca1b", [1, 1, 1], floor);
  for (const dx of [-0.81, 0.81]) b.box([9.63 + dx, 11.64, -0.72], [0.44, 0.02, 3.14], white);
  b.box([9.63, 11.64, -0.72], [1.72, 0.021, 0.43], white);
  for (const x of [5.67, 13.59])
    for (const z of [-4.65, 3.22]) {
      b.cyl([x, 11.76, z], 0.088, 0.28, frame);
      b.oval([x, 11.92, z], [0.1, 0.12, 0.1], "#fa211e", [0, 0, 0], "lit");
    }
  // Open light well, hipped glass roof, steel rafters and suspended circular lamps
  for (const s of [-1, 1]) {
    b.box([s * 3.97, 11.9, 2.7], [0.52, 1.7, 7.95], white);
    b.box([0, 11.9, 2.7 + s * 3.7], [8.25, 1.7, 0.51], white);
    b.box([s * 3.59, 12.82, 2.7], [0.21, 0.2, 6.78], frame);
    b.box([0, 12.82, 2.7 + s * 3.4], [7.39, 0.2, 0.21], frame);
    b.sheet([0, 13.28, 2.7 + s * 1.7], 7.2, 3.55, "reflections", [-pi / 2 + s * 0.26, 0, 0]);
    for (let i = 0; i <= 9; i++)
      b.rod([-3.6 + i * 0.8, 12.85, 2.7 + s * 3.4], [-3.6 + i * 0.8, 13.75, 2.7], 0.047, frame);
    for (let i = 0; i < 3; i++)
      b.box([0, 12.85 + i * 0.45, 2.7 + s * (3.4 - i * 1.7)], [7.28, 0.072, 0.072], frame);
  }
  b.box([0, 12.62, 2.7], [7.2, 0.035, 6.7], "#698494");
  for (const y of [7.02, 9.83]) b.ring([0, y, 4.17], 1.32, 0.047, "#ffe4ab", "lit");
}
function canopy(b: Parts) {
  b.box([0, 3.99, 8.07], [16, 0.45, 5.93], white);
  b.box([0, 4.23, 8.07], [15.81, 0.05, 5.73], "#969496");
  for (let i = 0; i < 18; i++) b.box([0, 4.26, 5.33 + i * 0.32], [15.82, 0.024, 0.028], "#747476");
  b.box([0, 3.746, 8.06], [15.93, 0.065, 5.89], "#955928");
  for (let x = -7.9; x < 8; x += 0.155) b.box([x, 3.7, 8.05], [0.133, 0.061, 5.87], "#d89654");
  for (const z of [7, 8.65, 10.29])
    for (let x = -7; x < 8; x += 2) {
      b.cyl([x, 3.66, z], 0.146, 0.015, "#895027");
      b.cyl([x, 3.645, z], 0.123, 0.022, "#fff6cd", "lit");
    }
  for (const x of [-4.98, 4.98])
    for (const z of [6.8, 10.42]) {
      b.cyl([x, 2, z], 0.235, 3.34, white, "solid", 24);
      b.box([x, 0.51, z], [0.7, 1.03, 0.7], sand, "stone");
      b.shadow(x, z, 2, 2);
    }
  b.texture("canopy", sign("EMERGENCY & TRIAGE", "#152646", white, 1536, 107, 11));
  b.box([0, 3.97, 11.07], [15.96, 0.53, 0.1], navy);
  b.sheet([0, 3.97, 11.126], 7.75, 0.53, "canopy");
  b.box([-3.96, 3.97, 11.134], [0.165, 0.49, 0.022], red);
}
export function buildAtrium() {
  const b = new Parts();
  glazing(b);
  for (const s of [-1, 1]) {
    const x = 9.55 * s;
    for (const y of [3.65, 7.23]) {
      slab(b, x, y, -0.74, 11.72, 0.35, 13.55, 0.82);
      b.box([x, y - 0.25, 5.33], [10.42, 0.105, 1.11], "#baafa1");
    }
    b.box([s * 14.19, 5.32, -0.95], [1.46, 10.62, 12.58], sand, "stone");
    b.box([s * 4.46, 5.41, 5.85], [0.38, 10.8, 1.74], white);
    b.box([s * 4.19, 5.41, 6.51], [0.154, 10.8, 0.25], "#e6e0d7");
    for (let j = 0; j < 3; j++) {
      const y = 1.8 + j * 3.6;
      screen(b, x, y, 5.29, 9.51, 3.34, 8);
      b.box([s * 10, y, -2], [8.9, 3.51, 0.25], "#6e6455");
      b.box([s * 12.99, y, 1.5], [0.14, 3.5, 6.8], "#957958");
      b.box([s * 9.6, y + 1.59, 2.44], [10, 0.12, 5.4], "#c5a67f");
      for (const t of [7.5, 10.45, 12.8]) {
        b.box([s * t, y + 1.5, 2.5], [1.6, 0.05, 0.16], glow, "lit");
        b.box([s * t, y - 0.98, 3], [1.87, 0.42, 1.5], "#92a09d");
        b.box([s * t, y - 0.63, 2.89], [1.76, 0.18, 1.6], white);
        b.box([s * (t + 0.67), y - 0.37, 2.8], [0.18, 0.42, 1], white);
        b.box([s * t, y - 0.39, 3.79], [1.6, 0.05, 0.045], steel);
      }
      if (j > 0)
        for (const start of [5.33, 10.16])
          for (let i = 0; i < 5; i++) {
            const x = s * (start + i * 0.48);
            b.box([x, y, 5.63], [0.172, 3.22, 0.414], "#daa461");
            b.box([x - 0.093, y, 5.868], [0.025, 3.22, 0.054], "#965a25");
          }
      b.at([14.94 * s, y, 0], (s * pi) / 2);
      for (const z of [-3.62, 0.2, 3.6]) {
        b.box([z, 0, 0], [2.3, 2.91, 0.04], frame);
        b.sheet([z, 0, 0.033], 2.1, 2.7, "reflections");
        b.box([z, 0, 0.065], [0.07, 2.8, 0.09], dark);
      }
      b.reset();
    }
    for (let j = 0; j < 10; j++) {
      const x = s * (5.04 + j * 0.99);
      plant(b, x, 3.86, 5.85, 0.82 + (j % 4 === 0 ? 0.62 : 0), j * 327);
      if (j % 4 === 0) plant(b, x, 7.42, 5.81, 0.84, j * 55);
      if (j >= 3)
        for (let k = 0; k < 4; k++)
          plant(b, x + k * 0.24, 3.52 - 0.18 * Math.sin(j * k + 3) ** 2, 6.045, 0.54 + 0.19 * k, 34 * k + j);
    }
  }
  b.box([0, 5.4, -6.89], [29.5, 10.9, 0.36], sand, "stone");
  b.box([0, 3.66, -0.26], [10, 0.24, 13.5], white);
  b.box([0, 7.2, -1.1], [10, 0.31, 11.75], "#e9d8c0");
  b.box([0, 7.3, -3.95], [9.18, 7.34, 0.15], "#9a744e");
  for (const s of [-1, 1]) b.box([s * 4.27, 7.55, 0.35], [0.2, 7.22, 10.3], "#bb9263");
  for (const y of [3.87, 7.37]) {
    for (let i = 0; i < 6; i++) {
      const x = -3.04 + i * 1.2;
      b.box([x, y + 1.19, -3.84], [0.99, 2.27, 0.05], "#524735");
      b.box([x, y + 2.37, -3.76], [1.06, 0.042, 0.035], glow, "lit");
    }
    for (let i = 0; i < 6; i++) b.box([-3.6 + i * 1.45, y + 1.1, -3.79], [0.083, 2.3, 0.14], "#644b31");
    for (const x of [-2.91, 2.91]) {
      plant(b, x, y, 4, 1.86, x * 87, true);
      b.box([x, y + 0.32, 2], [1.65, 0.55, 1.02], "#94734c");
    }
    for (let i = 0; i < 16; i++) b.box([-3.8 + i * 0.5, y + 0.52, 4.72], [0.032, 1.05, 0.045], steel);
    b.box([0, y + 1, 4.72], [8, 0.056, 0.048], steel);
  }
  screen(b, 0, 7.3, 6.38, 8.18, 6.38, 8);
  b.box([0, 7.18, 6.42], [8.45, 0.145, 0.21], frame);
  b.box([0, 11.35, 6.32], [8.94, 2.31, 0.68], white);
  b.box([0, 12.15, 6.67], [8.42, 0.72, 0.26], white);
  b.texture("name", sign("WATCHGUARD HOSPITAL", "#142548", white, 1536, 157, 7));
  b.box([0, 10.92, 6.76], [8.51, 0.96, 0.28], navy);
  b.sheet([0, 10.92, 6.911], 8.46, 0.93, "name");
  for (const d of [
    [0.245, 0.85],
    [0.85, 0.245],
  ])
    b.box([0, 11.98, 6.88], [d[0], d[1], 0.16], red);
  for (const s of [-1, 1]) {
    screen(b, s * 2.97, 1.87, 6.24, 2.94, 3.61, 3);
    b.box([s * 1.5, 1.62, 6.26], [0.12, 3.23, 0.2], frame);
    plant(b, s * 3.86, 0, 6.95, 1.85, 8, true);
    plant(b, s * 4.55, 4.26, 6.87, 1.3, 31);
  }
  b.box([0, 3.16, 6.28], [3.17, 0.22, 0.24], frame);
  canopy(b);
  roof(b);
  stair(b);
  return b.finish();
}
export function slidingDoor(s: number) {
  const b = new Parts();
  b.box([0, 1.53, 0], [1.48, 3.04, 0.035], "#a3c7d0", "glass");
  for (const x of [-0.72, 0.72]) b.box([x, 1.53, 0], [0.055, 3.05, 0.065], frame);
  for (const y of [0.05, 3.02]) b.box([0, y, 0], [1.47, 0.07, 0.075], frame);
  b.box([-s * 0.53, 1.23, 0.09], [0.038, 0.72, 0.055], steel);
  const door = b.finish(false);
  door.position.set(s * 0.75, 0, 6.36);
  return door;
}
