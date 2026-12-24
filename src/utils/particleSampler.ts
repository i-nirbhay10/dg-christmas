import * as THREE from 'three';

export type ParticleRole = 0 | 1 | 2 | 3; // 0: base, 1: ornament/light, 2: star/spark, 3: trail/snow

export interface DGParticlePoint {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  scale: number;
  rotZ: number;
  opacity: number;
  glyphIndex: number;
  role: ParticleRole;
}

export interface FormationData {
  count: number;
  positions: Float32Array;
  colors: Float32Array;
  meta: Float32Array; // vec4: scale, rotZ, opacity, glyphIndex
  roles: Float32Array;
}

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

export function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function packFormation(points: DGParticlePoint[], targetCount: number, seed = 42): FormationData {
  const normalized = normalizePointsToCount(points, targetCount, seed);
  const positions = new Float32Array(targetCount * 3);
  const colors = new Float32Array(targetCount * 3);
  const meta = new Float32Array(targetCount * 4);
  const roles = new Float32Array(targetCount);

  for (let i = 0; i < targetCount; i++) {
    const p = normalized[i];
    positions[i * 3] = p.x;
    positions[i * 3 + 1] = p.y;
    positions[i * 3 + 2] = p.z;
    colors[i * 3] = p.r;
    colors[i * 3 + 1] = p.g;
    colors[i * 3 + 2] = p.b;
    meta[i * 4] = p.scale;
    meta[i * 4 + 1] = p.rotZ;
    meta[i * 4 + 2] = p.opacity;
    meta[i * 4 + 3] = p.glyphIndex;
    roles[i] = p.role;
  }

  return { count: targetCount, positions, colors, meta, roles };
}

export function normalizePointsToCount(
  points: DGParticlePoint[],
  targetCount: number,
  seed = 101
): DGParticlePoint[] {
  if (points.length === 0) {
    const rng = createSeededRandom(seed);
    return Array.from({ length: targetCount }, (_, i) => ({
      x: (rng() - 0.5) * 18,
      y: (rng() - 0.5) * 10,
      z: (rng() - 0.5) * 8,
      r: 0.83,
      g: 0.69,
      b: 0.22,
      scale: 0.16,
      rotZ: (rng() - 0.5) * 0.6,
      opacity: 0.45,
      glyphIndex: i % 4,
      role: 0,
    }));
  }

  if (points.length === targetCount) {
    return points;
  }

  const rng = createSeededRandom(seed);
  if (points.length > targetCount) {
    // Stratified downsample preserving ordering diversity
    const out: DGParticlePoint[] = new Array(targetCount);
    const step = points.length / targetCount;
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.min(points.length - 1, Math.floor(i * step + rng() * Math.max(0.01, step * 0.5)));
      out[i] = points[idx];
    }
    return out;
  }

  // Upsample cleanly with gentle spatial jitter around existing points
  const out: DGParticlePoint[] = new Array(targetCount);
  for (let i = 0; i < targetCount; i++) {
    if (i < points.length) {
      out[i] = points[i];
    } else {
      const src = points[Math.floor(rng() * points.length)];
      out[i] = {
        ...src,
        x: src.x + (rng() - 0.5) * 0.08,
        y: src.y + (rng() - 0.5) * 0.08,
        z: src.z + (rng() - 0.5) * 0.1,
        scale: src.scale * (0.86 + rng() * 0.28),
        glyphIndex: rng() > 0.5 ? 0 : 1,
      };
    }
  }
  return out;
}

export interface CanvasSampleOptions {
  width?: number;
  height?: number;
  worldWidth: number;
  worldHeight: number;
  step?: number;
  edgeBoost?: number;
  depthThickness?: number;
  threshold?: number;
  seed?: number;
  defaultScale?: number;
  palette?: (nx: number, ny: number, isEdge: boolean, rng: () => number) => {
    rgb: [number, number, number];
    role?: ParticleRole;
    glyphIndex?: number;
    scaleMul?: number;
    opacity?: number;
    rotZ?: number;
  };
}

export function sampleCanvasShape(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options: CanvasSampleOptions
): DGParticlePoint[] {
  const width = options.width ?? 360;
  const height = options.height ?? 240;
  const step = options.step ?? 2;
  const threshold = options.threshold ?? 40;
  const depthThickness = options.depthThickness ?? 0.35;
  const edgeBoost = options.edgeBoost ?? 0.72;
  const defaultScale = options.defaultScale ?? 0.2;
  const rng = createSeededRandom(options.seed ?? 777);

  if (typeof document === 'undefined') return [];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.clearRect(0, 0, width, height);
  drawFn(ctx, width, height);

  const img = ctx.getImageData(0, 0, width, height).data;
  canvas.width = 0;
  canvas.height = 0;
  const pts: DGParticlePoint[] = [];

  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = (y * width + x) * 4;
      const a = img[idx + 3];
      if (a < threshold) continue;

      const rCol = img[idx];
      const gCol = img[idx + 1];
      const bCol = img[idx + 2];

      const aL = img[(y * width + (x - 1)) * 4 + 3];
      const aR = img[(y * width + (x + 1)) * 4 + 3];
      const aU = img[((y - 1) * width + x) * 4 + 3];
      const aD = img[((y + 1) * width + x) * 4 + 3];
      const isEdge = aL < threshold || aR < threshold || aU < threshold || aD < threshold;

      if (!isEdge && rng() > 0.62) continue;
      if (isEdge && rng() > edgeBoost + 0.28) continue;

      const jx = x + (rng() - 0.5) * step * 0.7;
      const jy = y + (rng() - 0.5) * step * 0.7;
      const nx = jx / width;
      const ny = jy / height;
      const wx = (nx - 0.5) * options.worldWidth;
      const wy = (0.5 - ny) * options.worldHeight;
      const wz = (rng() - 0.5) * depthThickness * (isEdge ? 0.55 : 1.0);

      let rgb: [number, number, number] = [rCol / 255, gCol / 255, bCol / 255];
      let role: ParticleRole = isEdge ? 1 : 0;
      let glyphIndex = rng() < 0.5 ? 0 : 1;
      let scaleMul = isEdge ? 1.08 : 0.88;
      let opacity = (a / 255) * (isEdge ? 0.98 : 0.78);
      let rotZ = (rng() - 0.5) * 0.35;

      if (options.palette) {
        const styled = options.palette(nx, ny, isEdge, rng);
        rgb = styled.rgb;
        if (styled.role !== undefined) role = styled.role;
        if (styled.glyphIndex !== undefined) glyphIndex = styled.glyphIndex;
        if (styled.scaleMul !== undefined) scaleMul = styled.scaleMul;
        if (styled.opacity !== undefined) opacity = styled.opacity;
        if (styled.rotZ !== undefined) rotZ = styled.rotZ;
      }

      pts.push({
        x: wx,
        y: wy,
        z: wz,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        scale: defaultScale * scaleMul * (0.85 + rng() * 0.32),
        rotZ,
        opacity,
        glyphIndex,
        role,
      });
    }
  }

  return pts;
}

export interface SVGSampleOptions extends CanvasSampleOptions {
  viewBoxWidth?: number;
  viewBoxHeight?: number;
  strokeWidth?: number;
  fill?: string;
  stroke?: string;
}

/**
 * Converts an SVG path string (or array of path strings) into 3D D/G particle coordinates.
 */
export function createShapeFromSVG(
  svgPaths: string | string[],
  options: SVGSampleOptions
): DGParticlePoint[] {
  const paths = Array.isArray(svgPaths) ? svgPaths : [svgPaths];
  const vw = options.viewBoxWidth ?? 100;
  const vh = options.viewBoxHeight ?? 100;

  return sampleCanvasShape((ctx, w, h) => {
    const sx = w / vw;
    const sy = h / vh;
    const scale = Math.min(sx, sy) * 0.9;
    const ox = (w - vw * scale) * 0.5;
    const oy = (h - vh * scale) * 0.5;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.fillStyle = options.fill ?? '#9ED8F5';
    ctx.strokeStyle = options.stroke ?? '#F5FAFF';
    ctx.lineWidth = options.strokeWidth ?? 1.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const d of paths) {
      const path2d = new Path2D(d);
      if (options.fill !== 'none') ctx.fill(path2d);
      if ((options.strokeWidth ?? 1.8) > 0 && options.stroke !== 'none') ctx.stroke(path2d);
    }
    ctx.restore();
  }, options);
}

/**
 * Samples text rendered on canvas into particle coordinates.
 */
export function sampleTextToParticles(
  text: string,
  options: {
    worldWidth: number;
    worldHeight: number;
    font?: string;
    colorHex?: string;
    step?: number;
    depthThickness?: number;
    defaultScale?: number;
    seed?: number;
  }
): DGParticlePoint[] {
  const [r, g, b] = hexToRgb(options.colorHex ?? '#BAE6FD');
  return sampleCanvasShape(
    (ctx, w, h) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = options.font ?? `700 ${Math.floor(h * 0.58)}px "Cinzel", Georgia, serif`;
      ctx.fillText(text, w * 0.5, h * 0.52);
    },
    {
      width: 440,
      height: 220,
      worldWidth: options.worldWidth,
      worldHeight: options.worldHeight,
      step: options.step ?? 2,
      depthThickness: options.depthThickness ?? 0.25,
      defaultScale: options.defaultScale ?? 0.2,
      seed: options.seed ?? 303,
      palette: (_nx, _ny, isEdge, rng) => ({
        rgb: isEdge ? lerpRgb([r, g, b], [1, 0.96, 0.84], 0.35) : [r, g, b],
        role: isEdge ? 1 : 0,
        glyphIndex: rng() < 0.5 ? 0 : 1,
        scaleMul: isEdge ? 1.05 : 0.85,
        opacity: isEdge ? 0.98 : 0.82,
      }),
    }
  );
}

