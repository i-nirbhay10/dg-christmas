import * as THREE from 'three';
import {
  ATLAS_GRID_COLS,
  ATLAS_GRID_ROWS,
} from '@/engine/TypographyGenerator';
import { withBasePath } from '@/config/experience';
import { createSeededRandom } from '@/utils/particleSampler';

export const DEFAULT_FINALE_IMAGE = withBasePath('/images/dg-team.jpg?v=2');

// Power-of-two horizontal glyph strip (16 x 64x64 cells = 1024x64, uploaded ONCE at mount!)
const TEAM_ATLAS_SLOTS = 16;
const TEAM_ATLAS_CELL = 64;
const TEAM_UNIQUE_GLYPHS = ['D', 'G', '✦', '*', '+', '·', '◆', '○', '✧', 'd', 'g'] as const;
// Weighted glyph picker matching the original D/G typography distribution
const TEAM_POOL_INDICES = [0, 1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function createTeamGlyphAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEAM_ATLAS_SLOTS * TEAM_ATLAS_CELL;
  canvas.height = TEAM_ATLAS_CELL;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(TEAM_ATLAS_CELL * 0.78)}px Georgia, serif`;
    for (let i = 0; i < TEAM_UNIQUE_GLYPHS.length; i++) {
      ctx.fillText(
        TEAM_UNIQUE_GLYPHS[i],
        (i + 0.5) * TEAM_ATLAS_CELL,
        TEAM_ATLAS_CELL * 0.52
      );
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const PHOTO_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PHOTO_FRAG = /* glsl */ `
uniform sampler2D uPhoto;
uniform float uOpacity;
uniform float uDissolve; // 0 = full-clarity intact photo, 1 = completely hidden
uniform float uTime;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float roundedBoxSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  if (uOpacity <= 0.004 || uDissolve >= 0.998) discard;

  vec2 c = vUv - 0.5;
  float sd = roundedBoxSDF(c, vec2(0.49, 0.485), 0.024);
  float edgeMask = 1.0 - smoothstep(-0.008, 0.006, sd);

  // Smooth pixel-stipple progressive reveal (1 -> 0 reveals original photo organically from center & highlights)
  float edgeDist = length(c * vec2(1.12, 1.0));
  float n = hash(floor(vUv * vec2(160.0, 108.0))) * 0.28;
  float threshold = (0.86 - edgeDist) * 0.72 + n;
  float dissolveMask = smoothstep(uDissolve * 1.18 - 0.14, uDissolve * 1.18 + 0.06, threshold);

  float alpha = edgeMask * dissolveMask * uOpacity;
  if (alpha < 0.008) discard;

  vec3 tex = texture2D(uPhoto, vUv).rgb;
  // Subtle icy-silver shimmer strictly along the active progressive reveal front
  float edgeRim = smoothstep(0.075, 0.0, abs(threshold - uDissolve * 1.18)) * smoothstep(0.02, 0.22, uDissolve) * (1.0 - smoothstep(0.88, 1.0, uDissolve));
  tex += vec3(0.68, 0.9, 1.0) * edgeRim * 0.72;

  // Hairline frosted glass border sheen
  float frameLine = smoothstep(0.007, 0.0, abs(sd + 0.004));
  tex += vec3(0.82, 0.95, 1.0) * frameLine * 0.5 * (1.0 - uDissolve);

  gl_FragColor = vec4(tex, alpha);
}
`;

const TEAM_GLYPH_VERT = /* glsl */ `
attribute vec4 aStartTarget; // x: startX, y: startY, z: targetX, w: targetY
attribute vec3 aColor;
attribute vec4 aAnim;        // x: delay, y: phase, z: rotStart, w: arcOffset
attribute vec2 aGlyph;       // x: atlasSlot, y: sizeWorld

uniform float uProgress;
uniform float uTime;
uniform float uCharFade;
uniform float uReducedMotion;
uniform vec2 uFrameSize;
uniform vec2 uFloatAmp;

varying vec2 vUv;
varying vec2 vFrameUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;

void main() {
  float asmLocal = clamp((uProgress - 0.06 - aAnim.x * 0.41) / 0.3, 0.0, 1.0);
  float asmT = asmLocal * asmLocal * asmLocal * (asmLocal * (asmLocal * 6.0 - 15.0) + 10.0);

  float motionScale = mix(1.0, 0.25, uReducedMotion);
  float floatEnv = 1.0 - clamp((uProgress - 0.14) / 0.34, 0.0, 1.0);
  float floatX = sin(uTime * 1.15 + aAnim.y) * uFloatAmp.x * floatEnv * motionScale;
  float floatY = cos(uTime * 0.95 + aAnim.y * 1.3) * uFloatAmp.y * floatEnv * motionScale;
  float arcLift = sin(asmT * 3.14159265) * aAnim.w * motionScale;

  vec2 center = mix(aStartTarget.xy, aStartTarget.zw, asmT);
  center.x += floatX + arcLift * 0.32;
  center.y += floatY + abs(arcLift) * 0.2;

  float rot = aAnim.z * (1.0 - asmT);
  float cs = cos(rot);
  float sn = sin(rot);
  vec2 localCorner = position.xy * aGlyph.y;
  vec2 rotCorner = vec2(
    localCorner.x * cs - localCorner.y * sn,
    localCorner.x * sn + localCorner.y * cs
  );
  vec2 worldPos = center + rotCorner;

  vFrameUv = worldPos / max(uFrameSize, vec2(0.001)) + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 0.0, 1.0);

  float crRaw = clamp((asmT - 0.04) / 0.48, 0.0, 1.0);
  float colorReveal = crRaw * crRaw * (3.0 - 2.0 * crRaw);
  vColor = mix(vec3(0.812, 0.922, 1.0), aColor, colorReveal);
  vAlpha = (0.58 + asmT * 0.42) * uCharFade;
  vUv = uv;
  vGlyph = aGlyph.x;
}
`;

const TEAM_GLYPH_FRAG = /* glsl */ `
uniform sampler2D uGlyphAtlas;
uniform float uAtlasSlots;

varying vec2 vUv;
varying vec2 vFrameUv;
varying vec3 vColor;
varying float vAlpha;
varying float vGlyph;

float roundedBoxSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  if (vAlpha < 0.015) discard;
  vec2 c = vFrameUv - 0.5;
  float sd = roundedBoxSDF(c, vec2(0.49, 0.485), 0.024);
  float edgeMask = 1.0 - smoothstep(-0.008, 0.006, sd);
  if (edgeMask < 0.01) discard;

  float slot = floor(vGlyph + 0.5);
  vec2 atlasUv = vec2(
    (slot + clamp(vUv.x, 0.02, 0.98)) / uAtlasSlots,
    clamp(vUv.y, 0.02, 0.98)
  );
  float glyphAlpha = texture2D(uGlyphAtlas, atlasUv).a;
  float alpha = glyphAlpha * edgeMask * vAlpha;
  if (alpha < 0.02) discard;

  gl_FragColor = vec4(vColor, alpha);
}
`;

const FINALE_VERT = /* glsl */ `
attribute vec3 aTargetPos;
attribute vec3 aSwirlPos;
attribute vec3 aColor;
attribute vec4 aMeta;
attribute vec4 aSeed;

uniform float uTime;
uniform float uBreak;
uniform float uGlyphMix;
uniform float uAssemble;
uniform float uFinishGlow;
uniform float uSheen;
uniform float uOpacity;
uniform float uReducedMotion;
uniform vec2 uParallax;

varying vec2 vUv;
varying vec3 vColor;
varying float vGlyph;
varying float vLum;
varying float vEdge;
varying float vAlpha;
varying float vGlyphMix;
varying float vFinish;
varying float vSparkle;
varying float vSheenHit;

float smoother(float t) {
  float c = clamp(t, 0.0, 1.0);
  return c * c * c * (c * (c * 6.0 - 15.0) + 10.0);
}

void main() {
  float motionScale = mix(1.0, 0.3, uReducedMotion);

  float radialNorm = clamp(length(aTargetPos.xy) / 9.2, 0.0, 1.0);
  float breakDelay = (1.0 - radialNorm) * 0.3 + aSeed.x * 0.14;
  float breakT = smoother((uBreak - breakDelay) / 0.56);

  float asmDelay = aSeed.y * 0.38;
  float asmLinear = clamp((uAssemble - asmDelay) / 0.62, 0.0, 1.0);
  float asmT = 1.0 - pow(1.0 - asmLinear, 3.0);

  float ph = aSeed.x * 6.2831853;
  vec3 flatPos = vec3(aTargetPos.x, aTargetPos.y, 0.02);

  vec3 vortex = aSwirlPos;
  float swirlAngle = (uTime * 0.46 + breakT * 1.35 - asmT * 1.35) * (aSeed.z > 0.5 ? 1.0 : -1.0) * 0.55 * motionScale;
  float csV = cos(swirlAngle);
  float snV = sin(swirlAngle);
  vortex.xz = mat2(csV, -snV, snV, csV) * vortex.xz;
  vortex.y += sin(uTime * 1.35 + ph + vortex.x * 0.28) * 0.6 * motionScale;
  vortex.x += cos(uTime * 1.1 + ph * 1.3 + vortex.y * 0.24) * 0.42 * motionScale;

  vec3 finalPos = vec3(aTargetPos.x, aTargetPos.y, aTargetPos.z * uFinishGlow * 0.72);

  vec3 pos = mix(flatPos, vortex, breakT);
  float midArc = sin(asmT * 3.14159265) * 1.2 * motionScale;
  vec3 assembledLerp = mix(vortex, finalPos, asmT);
  assembledLerp.z += midArc * (0.35 + aSeed.x * 0.7);
  assembledLerp.y += sin(asmT * 3.14159265) * (aSeed.x - 0.5) * 1.2 * motionScale;
  pos = mix(pos, assembledLerp, float(uAssemble > 0.001));

  pos.xy += uParallax * (0.09 + pos.z * 0.14) * motionScale;
  pos.z += sin(uTime * 0.75 + aTargetPos.x * 0.35 + aTargetPos.y * 0.25) * 0.045 * uFinishGlow * motionScale;

  vec4 mvCenter = modelViewMatrix * vec4(pos, 1.0);

  float flightEnv = breakT * (1.0 - asmT);
  float spin = (aSeed.x - 0.5) * 3.0 * flightEnv + sin(uTime * 1.5 + ph) * 1.0 * flightEnv * motionScale;
  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rotQuad = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);

  float dotScale = aMeta.x * 0.62;
  float flightScale = aMeta.x * (1.42 + 0.45 * aSeed.x);
  float finalScale = aMeta.x * (0.96 + aMeta.z * 0.18 + aSeed.w * 0.08);
  float size = mix(dotScale, flightScale, uGlyphMix * flightEnv + smoothstep(0.0, 0.5, breakT) * 0.5);
  size = mix(size, finalScale, asmT);
  mvCenter.xy += rotQuad * size;

  gl_Position = projectionMatrix * mvCenter;

  float diagCoord = (aTargetPos.x / 14.0 + 0.5) + (aTargetPos.y / 18.0) * 0.35;
  float sheenHit = exp(-pow((diagCoord - uSheen) * 7.5, 2.0)) * uFinishGlow;

  vUv = uv;
  vColor = aColor;
  vGlyph = aMeta.w;
  vLum = aMeta.z;
  vEdge = aSeed.w;
  vGlyphMix = uGlyphMix;
  vFinish = uFinishGlow;
  vSheenHit = sheenHit;
  vSparkle = 0.86 + 0.14 * sin(uTime * (1.5 + aSeed.x * 2.2) + ph);
  vAlpha = uOpacity * (0.74 + 0.26 * max(aMeta.z, aSeed.w));
}
`;

const FINALE_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec2 uAtlasGrid;

varying vec2 vUv;
varying vec3 vColor;
varying float vGlyph;
varying float vLum;
varying float vEdge;
varying float vAlpha;
varying float vGlyphMix;
varying float vFinish;
varying float vSparkle;
varying float vSheenHit;

void main() {
  if (vAlpha < 0.008) discard;

  vec2 centered = vUv - 0.5;
  float dotDist = length(centered) * 2.0;
  float dotMask = smoothstep(1.0, 0.18, dotDist);

  float idx = floor(mod(vGlyph + 0.5, uAtlasGrid.x * uAtlasGrid.y));
  float colIdx = mod(idx, uAtlasGrid.x);
  float rowIdx = floor(idx / uAtlasGrid.x);
  vec2 cellSize = 1.0 / uAtlasGrid;
  vec2 atlasUv = vec2(
    (colIdx + clamp(vUv.x, 0.01, 0.99)) * cellSize.x,
    (uAtlasGrid.y - 1.0 - rowIdx + clamp(vUv.y, 0.01, 0.99)) * cellSize.y
  );
  vec3 atlasSample = texture2D(uAtlas, atlasUv).rgb;
  float core = smoothstep(0.14, 0.72, atlasSample.r);
  float halo = atlasSample.g;

  float shapeCore = mix(dotMask, core, vGlyphMix);
  float shapeHalo = mix(dotMask * 0.35, halo * 0.18, vGlyphMix);

  float alpha = clamp(shapeCore * 1.08 + shapeHalo, 0.0, 1.0) * vAlpha;
  if (alpha < 0.035) discard;

  vec3 baseCol = vColor * (0.94 + 0.16 * vSparkle);
  vec3 edgeBoost = mix(baseCol, baseCol * 1.14 + vec3(0.03), vEdge * 0.45);
  vec3 highlightPearl = mix(edgeBoost, vec3(0.92, 0.97, 1.0), 0.12 * vFinish * smoothstep(0.75, 1.0, vLum));
  vec3 outColor = highlightPearl + vec3(0.78, 0.92, 1.0) * vSheenHit * 0.42;

  gl_FragColor = vec4(outColor, alpha);
}
`;

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

export interface FinaleImageSceneHandle {
  group: THREE.Group;
  setImage: (url: string) => void;
  update: (params: {
    globalTime: number;
    opacity: number;
    photoOpacity: number;
    photoDissolve: number;
    breakProgress: number;
    glyphMix: number;
    assembleProgress: number;
    finishGlow: number;
    sheen: number;
    reducedMotion: boolean;
    beatProgress?: number; // 0..1 natural progress inside finale_image beat
    isDissolving?: boolean;
  }) => void;
  setParallax: (x: number, y: number) => void;
  dispose: () => void;
}

/**
 * Finale Image Animation Scene.
 *
 * - For the FIRST UPLOADED DG Team image (`/images/dg-team.jpg`):
 *   Runs the dedicated HTML Canvas 2D character-to-photo reconstruction driven by the
 *   existing requestAnimationFrame loop:
 *     1. Image completely hidden -> scattered letters, symbols & particles
 *     2. Pixel-by-pixel arrangement using the exact source pixel positions & RGB colors
 *     3. Progressive reveal transforming characters into the exact original photograph
 *     4. Final display of the unmodified original DG Team photograph in full clarity
 *
 * - For any other uploaded custom photo: preserves the existing GPU D/G mosaic mode.
 */
export function createFinaleImageScene(
  atlasTexture: THREE.Texture,
  maxCols: number
): FinaleImageSceneHandle {
  const group = new THREE.Group();
  group.visible = false;

  const isMobileTier = maxCols < 85;

  // Shared rounded frosted arctic frame (preserves exact existing dimensions, position & design)
  const backingGeo = new THREE.PlaneGeometry(1, 1);
  const backingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0 }, uFinish: { value: 0 } },
    vertexShader: PHOTO_VERT,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uFinish;
      varying vec2 vUv;

      float roundedBoxSDF(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      void main() {
        vec2 c = vUv - 0.5;
        float sd = roundedBoxSDF(c, vec2(0.485, 0.482), 0.028);
        float fill = 1.0 - smoothstep(-0.01, 0.01, sd);
        float border = smoothstep(0.008, 0.0, abs(sd + 0.003));
        float softHalo = exp(-max(0.0, sd) * 32.0) * 0.28 * uFinish;
        vec3 bg = vec3(0.02, 0.052, 0.092);
        vec3 rim = vec3(0.72, 0.9, 1.0);
        vec3 col = mix(bg, rim, clamp(border * 0.85, 0.0, 1.0)) + rim * softHalo;
        float a = (fill * 0.84 + border * 0.65 + softHalo) * uOpacity;
        if (a < 0.005) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const backingMesh = new THREE.Mesh(backingGeo, backingMat);
  backingMesh.position.set(0, 0.35, -0.34);
  backingMesh.renderOrder = 0;
  group.add(backingMesh);

  // Original unmodified photo mesh (displays in full clarity at the end of DG Team sequence)
  const photoGeo = new THREE.PlaneGeometry(1, 1);
  const photoMat = new THREE.ShaderMaterial({
    vertexShader: PHOTO_VERT,
    fragmentShader: PHOTO_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPhoto: { value: null },
      uOpacity: { value: 0 },
      uDissolve: { value: 1 },
      uTime: { value: 0 },
    },
  });
  const photoMesh = new THREE.Mesh(photoGeo, photoMat);
  photoMesh.position.set(0, 0.35, 0.08);
  photoMesh.renderOrder = 1;
  group.add(photoMesh);

  // Zero-CPU-overhead GPU-instanced character layer for the DG Team sequence
  // (replaces per-frame DirectWrite fillText + 1.5MB texImage2D uploads with a single draw call at locked 60 FPS!)
  const teamGlyphAtlasTex = createTeamGlyphAtlas();
  const teamQuad = new THREE.PlaneGeometry(1, 1);
  const teamGlyphGeo = new THREE.InstancedBufferGeometry();
  teamGlyphGeo.index = teamQuad.index;
  teamGlyphGeo.setAttribute('position', teamQuad.getAttribute('position'));
  teamGlyphGeo.setAttribute('uv', teamQuad.getAttribute('uv'));
  teamGlyphGeo.instanceCount = 0;
  teamQuad.dispose();
  teamGlyphGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 42);

  const teamGlyphMat = new THREE.ShaderMaterial({
    vertexShader: TEAM_GLYPH_VERT,
    fragmentShader: TEAM_GLYPH_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uGlyphAtlas: { value: teamGlyphAtlasTex },
      uAtlasSlots: { value: TEAM_ATLAS_SLOTS },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uCharFade: { value: 0 },
      uReducedMotion: { value: 0 },
      uFrameSize: { value: new THREE.Vector2(13.8, 9.2) },
      uFloatAmp: { value: new THREE.Vector2(0.28, 0.22) },
    },
  });
  const teamGlyphMesh = new THREE.Mesh(teamGlyphGeo, teamGlyphMat);
  // Virtually flush with photoMesh (z = 0.08) so every character aligns pixel-for-pixel with zero edge parallax shift!
  teamGlyphMesh.position.set(0, 0.35, 0.085);
  teamGlyphMesh.renderOrder = 2;
  teamGlyphMesh.frustumCulled = false;
  teamGlyphMesh.visible = false;
  group.add(teamGlyphMesh);

  // Custom-photo GPU D/G mosaic mesh (preserved for any non-default uploaded photo)
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = 0;
  baseQuad.dispose();
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 42);

  const mat = new THREE.ShaderMaterial({
    vertexShader: FINALE_VERT,
    fragmentShader: FINALE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uAtlas: { value: atlasTexture },
      uAtlasGrid: { value: new THREE.Vector2(ATLAS_GRID_COLS, ATLAS_GRID_ROWS) },
      uTime: { value: 0 },
      uBreak: { value: 0 },
      uGlyphMix: { value: 0 },
      uAssemble: { value: 0 },
      uFinishGlow: { value: 0 },
      uSheen: { value: -0.4 },
      uOpacity: { value: 0 },
      uReducedMotion: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });
  const particleMesh = new THREE.Mesh(geo, mat);
  particleMesh.position.set(0, 0.35, 0);
  particleMesh.frustumCulled = false;
  particleMesh.renderOrder = 2;
  group.add(particleMesh);

  let photoTexture: THREE.Texture | null = null;
  let disposed = false;
  let currentToken = 0;
  let aspect = 1.5;
  let isTeamMode = true;
  let teamReady = false;

  const updateWorldDimensions = () => {
    const maxW = 15.2;
    const maxH = 9.2;
    let w = maxW;
    let h = w / Math.max(0.45, aspect);
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    photoMesh.scale.set(w, h, 1);
    teamGlyphMat.uniforms.uFrameSize.value.set(w, h);
    backingMesh.scale.set(w + 0.52, h + 0.52, 1);
    return { w, h };
  };

  /**
   * Samples exact source image pixels via HTML Canvas 2D ONCE at load and uploads
   * them into GPU instanced buffers (zero per-frame fillText, zero per-frame texImage2D!).
   */
  const buildTeamGlyphInstances = (img: HTMLImageElement, worldW: number, worldH: number) => {
    // Cap the long side (72 desktop / 54 mobile) so portrait & landscape photos keep crisp square cells & fast GPU count!
    const longCells = isMobileTier ? 54 : 72;
    const cols = aspect >= 1 ? longCells : Math.max(28, Math.round(longCells * aspect));
    const rows = aspect >= 1 ? Math.max(24, Math.round(longCells / aspect)) : longCells;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) return;
    sCtx.drawImage(img, 0, 0, cols, rows);
    const rgba = sCtx.getImageData(0, 0, cols, rows).data;
    // Release offscreen pixel-sampling canvas memory immediately
    sampleCanvas.width = 0;
    sampleCanvas.height = 0;

    const count = cols * rows;
    const startTarget = new Float32Array(count * 4);
    const colors = new Float32Array(count * 3);
    const anim = new Float32Array(count * 4);
    const glyph = new Float32Array(count * 2);

    const rng = createSeededRandom(202601);
    const cellW = worldW / cols;
    const cellH = worldH / rows;
    // Snug serif glyph sizing eliminates dark checkerboard gaps between neighboring characters
    const glyphSize = Math.max(cellW, cellH) * 1.48;
    teamGlyphMat.uniforms.uFloatAmp.value.set(worldW * 0.018, worldH * 0.022);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const p = i * 4;
        const r = rgba[p] / 255;
        const g = rgba[p + 1] / 255;
        const b = rgba[p + 2] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        const targetX = ((x + 0.5) / cols - 0.5) * worldW;
        const targetY = (0.5 - (y + 0.5) / rows) * worldH;

        // Scatter cleanly inside the visible rounded frame (zero particles spawned off-canvas!)
        const angle = rng() * Math.PI * 2;
        const radius = 0.14 + Math.pow(rng(), 0.75) * 0.86;
        const startX = Math.max(
          -worldW * 0.47,
          Math.min(worldW * 0.47, Math.cos(angle) * radius * worldW * 0.5)
        );
        const startY = Math.max(
          -worldH * 0.47,
          Math.min(worldH * 0.47, Math.sin(angle) * radius * worldH * 0.46)
        );

        const nx = (x + 0.5) / cols - 0.5;
        const ny = (y + 0.5) / rows - 0.5;
        const distFromCenter = Math.min(1, Math.hypot(nx * 1.4, ny * 1.6));
        const delay = Math.max(
          0,
          Math.min(0.46, distFromCenter * 0.24 + (1 - lum) * 0.12 + rng() * 0.12)
        );

        startTarget[i * 4] = startX;
        startTarget[i * 4 + 1] = startY;
        startTarget[i * 4 + 2] = targetX;
        startTarget[i * 4 + 3] = targetY;

        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;

        anim[i * 4] = delay;
        anim[i * 4 + 1] = rng() * Math.PI * 2;
        anim[i * 4 + 2] = (rng() - 0.5) * 2.4;
        anim[i * 4 + 3] = (rng() - 0.5) * (isMobileTier ? worldH * 0.11 : worldH * 0.14);

        const slot =
          (x + y) % 3 === 0
            ? 0
            : (x + y) % 3 === 1
              ? 1
              : TEAM_POOL_INDICES[Math.floor(rng() * TEAM_POOL_INDICES.length)];
        glyph[i * 2] = slot;
        glyph[i * 2 + 1] = glyphSize;
      }
    }

    teamGlyphGeo.setAttribute('aStartTarget', new THREE.InstancedBufferAttribute(startTarget, 4));
    teamGlyphGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    teamGlyphGeo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(anim, 4));
    teamGlyphGeo.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(glyph, 2));
    teamGlyphGeo.instanceCount = count;
    teamReady = true;
  };

  /** Builds existing GPU D/G mosaic (used only when user uploads a different custom image). */
  const buildCustomGpuMosaic = (img: HTMLImageElement, worldW: number, worldH: number) => {
    const cols = maxCols;
    const rows = Math.max(32, Math.round(cols / aspect));
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.fillStyle = '#071422';
    ctx.fillRect(0, 0, cols, rows);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, cols, rows);
    const rgba = ctx.getImageData(0, 0, cols, rows).data;
    sampleCanvas.width = 0;
    sampleCanvas.height = 0;

    const count = cols * rows;
    const lum = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      lum[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    }

    const targetPos = new Float32Array(count * 3);
    const swirlPos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const meta = new Float32Array(count * 4);
    const seed = new Float32Array(count * 4);

    const rng = createSeededRandom(20261224);
    const cellW = worldW / cols;
    const cellH = worldH / rows;
    const glyphBase = Math.max(cellW, cellH) * 1.18;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const nx = (x + 0.5) / cols;
        const ny = (y + 0.5) / rows;
        const wx = (nx - 0.5) * worldW;
        const wy = (0.5 - ny) * worldH;

        const l = lum[i];
        const lR = x < cols - 1 ? lum[i + 1] : l;
        const lD = y < rows - 1 ? lum[i + cols] : l;
        const edge = Math.min(1, (Math.abs(lR - l) + Math.abs(lD - l)) * 4.2);

        targetPos[i * 3] = wx;
        targetPos[i * 3 + 1] = wy;
        targetPos[i * 3 + 2] = l * 0.36 + edge * 0.18 - 0.16;

        const arm = i % 3;
        const r = 2.8 + Math.pow(rng(), 0.65) * 9.8;
        const ang = arm * ((Math.PI * 2) / 3) + r * 0.5 + (rng() - 0.5) * 1.25;
        swirlPos[i * 3] = Math.cos(ang) * r * 1.35;
        swirlPos[i * 3 + 1] = (rng() - 0.5) * 8.4 + Math.sin(ang * 2.0) * 1.5;
        swirlPos[i * 3 + 2] = Math.sin(ang) * r * 0.65;

        const p = i * 4;
        let sr = rgba[p] / 255;
        let sg = rgba[p + 1] / 255;
        let sb = rgba[p + 2] / 255;
        const avg = (sr + sg + sb) / 3;
        sr = avg + (sr - avg) * 1.18;
        sg = avg + (sg - avg) * 1.18;
        sb = avg + (sb - avg) * 1.18;
        const tc = (v: number) => Math.min(1, Math.pow(Math.max(0, Math.min(1, v)), 0.88) * 1.06 + 0.03);
        colors[i * 3] = tc(sr);
        colors[i * 3 + 1] = tc(sg);
        colors[i * 3 + 2] = tc(sb);

        meta[i * 4] = glyphBase;
        meta[i * 4 + 1] = 0;
        meta[i * 4 + 2] = l;
        meta[i * 4 + 3] = (x + y) % 2 === 0 ? 0 : 1;

        seed[i * 4] = rng();
        seed[i * 4 + 1] = Math.max(0, Math.min(1, 0.72 - l * 0.5 - edge * 0.28 + rng() * 0.18));
        seed[i * 4 + 2] = rng();
        seed[i * 4 + 3] = edge;
      }
    }

    geo.setAttribute('aTargetPos', new THREE.InstancedBufferAttribute(targetPos, 3));
    geo.setAttribute('aSwirlPos', new THREE.InstancedBufferAttribute(swirlPos, 3));
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
    geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = count;
  };

  const buildFromImage = (img: HTMLImageElement, teamDefault: boolean) => {
    if (disposed) return;

    isTeamMode = teamDefault;
    aspect = Math.max(
      0.3,
      Math.min(3.2, (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height))
    );
    const { w: worldW, h: worldH } = updateWorldDimensions();

    const nextTex = new THREE.Texture(img);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.minFilter = THREE.LinearFilter;
    nextTex.magFilter = THREE.LinearFilter;
    nextTex.needsUpdate = true;
    photoTexture?.dispose();
    photoTexture = nextTex;
    photoMat.uniforms.uPhoto.value = nextTex;

    if (teamDefault) {
      buildTeamGlyphInstances(img, worldW, worldH);
    } else {
      teamReady = false;
      teamGlyphGeo.instanceCount = 0;
      buildCustomGpuMosaic(img, worldW, worldH);
    }
  };

  const setImage = (url: string) => {
    const token = ++currentToken;
    const isDefault = url === DEFAULT_FINALE_IMAGE;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (token === currentToken && !disposed) buildFromImage(img, isDefault);
    };
    img.src = url;
  };

  setImage(DEFAULT_FINALE_IMAGE);

  return {
    group,
    setImage,
    update: (params) => {
      const ready = isTeamMode ? teamReady : geo.instanceCount > 0;
      const show = params.opacity > 0.004 && ready;
      group.visible = show;
      if (!show) return;

      if (isTeamMode) {
        // === FIRST UPLOADED DG TEAM IMAGE: Character Formation -> Pixel Reconstruction -> Full-Clarity Original Photo ===
        particleMesh.visible = false;

        const p = params.isDissolving
          ? 1.0
          : Math.max(0, Math.min(1, params.beatProgress ?? 0));

        // 1) Completely hide original photo until all 3,456/1,944 characters form the crisp portrait (0.56 -> 0.80)
        const photoReveal = smootherstep((p - 0.56) / 0.24);
        const photoDissolve = 1.0 - photoReveal; // 1 = completely hidden, 0 = 100% crisp full-clarity original photo
        const charFade = 1.0 - smootherstep((p - 0.62) / 0.2); // characters gently vanish into the exact original photo

        teamGlyphMesh.visible = charFade > 0.005;
        if (teamGlyphMesh.visible) {
          teamGlyphMat.uniforms.uProgress.value = p;
          teamGlyphMat.uniforms.uTime.value = params.globalTime;
          teamGlyphMat.uniforms.uCharFade.value = charFade * params.opacity;
          teamGlyphMat.uniforms.uReducedMotion.value = params.reducedMotion ? 1 : 0;
        }

        photoMesh.visible = photoReveal > 0.004;
        photoMat.uniforms.uTime.value = params.globalTime;
        photoMat.uniforms.uOpacity.value = params.opacity * Math.min(1, photoReveal * 1.15);
        photoMat.uniforms.uDissolve.value = photoDissolve;

        // Soft rounded arctic frosted frame eases gently in around the reconstructed photo
        backingMat.uniforms.uOpacity.value = params.opacity * (0.28 + photoReveal * 0.7);
        backingMat.uniforms.uFinish.value = photoReveal;
        return;
      }

      // === OTHER UPLOADED CUSTOM PHOTOS: Preserve existing GPU D/G mosaic mode ===
      teamGlyphMesh.visible = false;
      particleMesh.visible = true;

      photoMesh.visible = params.photoOpacity > 0.004 && params.photoDissolve < 0.996;
      photoMat.uniforms.uTime.value = params.globalTime;
      photoMat.uniforms.uOpacity.value = params.photoOpacity * params.opacity;
      photoMat.uniforms.uDissolve.value = params.photoDissolve;

      const backingVis = Math.max(params.photoOpacity * 0.75, params.finishGlow * 0.96);
      backingMat.uniforms.uOpacity.value = params.opacity * backingVis;
      backingMat.uniforms.uFinish.value = params.finishGlow;

      mat.uniforms.uTime.value = params.globalTime;
      mat.uniforms.uBreak.value = params.breakProgress;
      mat.uniforms.uGlyphMix.value = params.glyphMix;
      mat.uniforms.uAssemble.value = params.assembleProgress;
      mat.uniforms.uFinishGlow.value = params.finishGlow;
      mat.uniforms.uSheen.value = params.sheen;
      mat.uniforms.uOpacity.value = params.opacity;
      mat.uniforms.uReducedMotion.value = params.reducedMotion ? 1 : 0;
    },
    setParallax: (x, y) => {
      mat.uniforms.uParallax.value.set(x, y);
    },
    dispose: () => {
      disposed = true;
      currentToken++;
      photoTexture?.dispose();
      const atlasCanvas = teamGlyphAtlasTex.image as HTMLCanvasElement | undefined;
      if (atlasCanvas) {
        atlasCanvas.width = 0;
        atlasCanvas.height = 0;
      }
      teamGlyphAtlasTex.dispose();
      teamGlyphGeo.dispose();
      teamGlyphMat.dispose();
      backingGeo.dispose();
      backingMat.dispose();
      photoGeo.dispose();
      photoMat.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
