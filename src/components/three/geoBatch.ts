import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const _tmpColor = new THREE.Color();
const _tmpMat = new THREE.Matrix4();
const _tmpEuler = new THREE.Euler();

/**
 * Transforms a BufferGeometry into baked batch space, converts to non-indexed,
 * strips mismatched UV/attributes if needed, and stamps a uniform linear RGB vertex color.
 * Allows merging dozens of differently colored architectural meshes into 1 single draw call!
 */
export function bakeColoredPart(
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  hex: string,
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  // Strip UV so all merged geometries share exact (position, normal, color) attribute set
  if (g.hasAttribute("uv")) g.deleteAttribute("uv");

  if (scale) {
    g.scale(scale[0], scale[1], scale[2]);
  }
  if (rot) {
    _tmpEuler.set(rot[0], rot[1], rot[2]);
    _tmpMat.makeRotationFromEuler(_tmpEuler);
    g.applyMatrix4(_tmpMat);
  }
  g.translate(pos[0], pos[1], pos[2]);

  if (!g.hasAttribute("normal")) g.computeVertexNormals();

  const count = g.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  _tmpColor.set(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.dispose();
  return g;
}

/** Transforms a textured BufferGeometry into baked batch space (preserving UVs). */
export function bakeTexturedPart(
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (scale) {
    g.scale(scale[0], scale[1], scale[2]);
  }
  if (rot) {
    _tmpEuler.set(rot[0], rot[1], rot[2]);
    _tmpMat.makeRotationFromEuler(_tmpEuler);
    g.applyMatrix4(_tmpMat);
  }
  g.translate(pos[0], pos[1], pos[2]);
  if (!g.hasAttribute("normal")) g.computeVertexNormals();
  geo.dispose();
  return g;
}

/** Transforms a textured BufferGeometry into baked batch space (preserving UVs + vertex colors). */
export function bakeTexturedColoredPart(
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  hex: string,
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (scale) {
    g.scale(scale[0], scale[1], scale[2]);
  }
  if (rot) {
    _tmpEuler.set(rot[0], rot[1], rot[2]);
    _tmpMat.makeRotationFromEuler(_tmpEuler);
    g.applyMatrix4(_tmpMat);
  }
  g.translate(pos[0], pos[1], pos[2]);
  if (!g.hasAttribute("normal")) g.computeVertexNormals();

  const count = g.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  _tmpColor.set(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = _tmpColor.r;
    colors[i * 3 + 1] = _tmpColor.g;
    colors[i * 3 + 2] = _tmpColor.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.dispose();
  return g;
}

/**
 * Creates a plane whose UVs sample an exact pixel sub-rectangle [rx, ry, rw, rh]
 * of an atlas canvas of size [atlasW, atlasH] (CanvasTexture flipY = true).
 */
export function bakeAtlasPlane(
  width: number,
  height: number,
  pos: [number, number, number],
  rot: [number, number, number] | undefined,
  rect: [number, number, number, number],
  atlasSize: [number, number],
): THREE.BufferGeometry {
  const raw = new THREE.PlaneGeometry(width, height);
  const g = raw.toNonIndexed();
  raw.dispose();

  const [rx, ry, rw, rh] = rect;
  const [aw, ah] = atlasSize;
  const u0 = rx / aw;
  const u1 = (rx + rw) / aw;
  const vBottom = 1 - (ry + rh) / ah;
  const vTop = 1 - ry / ah;

  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), vBottom + v * (vTop - vBottom));
  }
  uv.needsUpdate = true;

  if (rot) {
    _tmpEuler.set(rot[0], rot[1], rot[2]);
    _tmpMat.makeRotationFromEuler(_tmpEuler);
    g.applyMatrix4(_tmpMat);
  }
  g.translate(pos[0], pos[1], pos[2]);
  return g;
}

/** Merges an array of prepared BufferGeometries and disposes intermediate parts cleanly. */
export function mergeBaked(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  if (!merged) {
    throw new Error("mergeBaked failed to merge geometries");
  }
  return merged;
}
