import * as THREE from 'three';
import {
  ATLAS_GRID_COLS,
  ATLAS_GRID_ROWS,
} from '@/engine/TypographyGenerator';
import { withBasePath } from '@/config/experience';
import { createSeededRandom } from '@/utils/particleSampler';

export const DEFAULT_FINALE_IMAGE = withBasePath('/images/dg-team.jpg');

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
uniform float uDissolve; // 0 = intact photo, 1 = completely dissolved into particles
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

  // Edge-to-center particle dissolve threshold (leaves zero overlay behind!)
  float edgeDist = length(c * vec2(1.12, 1.0));
  float n = hash(floor(vUv * vec2(160.0, 108.0))) * 0.28;
  float threshold = (0.86 - edgeDist) * 0.72 + n;
  float dissolveMask = smoothstep(uDissolve * 1.18 - 0.14, uDissolve * 1.18 + 0.06, threshold);

  float alpha = edgeMask * dissolveMask * uOpacity;
  if (alpha < 0.008) discard;

  vec3 tex = texture2D(uPhoto, vUv).rgb;
  // Crisp icy-silver glint right along the active breaking edge
  float edgeRim = smoothstep(0.075, 0.0, abs(threshold - uDissolve * 1.18)) * smoothstep(0.02, 0.22, uDissolve);
  tex += vec3(0.68, 0.9, 1.0) * edgeRim * 0.95;

  // Hairline frosted glass border sheen when photo appears
  float frameLine = smoothstep(0.007, 0.0, abs(sd + 0.004));
  tex += vec3(0.8, 0.94, 1.0) * frameLine * 0.55 * (1.0 - uDissolve);

  gl_FragColor = vec4(tex, alpha);
}
`;

const FINALE_VERT = /* glsl */ `
attribute vec3 aTargetPos;  // exact reconstructed (x, y, luminance depthZ)
attribute vec3 aSwirlPos;   // wide sweeping 3D vortex flight coordinate
attribute vec3 aColor;      // preserved vivid photographic RGB
attribute vec4 aMeta;       // x: finalSize, y: baseRotZ, z: luminance, w: glyphIndex (0=D, 1=G)
attribute vec4 aSeed;       // x: rand01, y: assemblyStagger, z: spinDir, w: edgeFactor

uniform float uTime;
uniform float uBreak;       // 0 = flat grid pixel, 1 = launched into vortex flight
uniform float uGlyphMix;    // 0 = luminous tiny pixel dot, 1 = crisp D or G character
uniform float uAssemble;    // 0 = flowing vortex, 1 = cleanly reconstructed final artwork
uniform float uFinishGlow;  // 0..1 gentle depth breathing & sheen once complete
uniform float uSheen;       // -0.35..1.35 horizontal diagonal moonlight sheen sweep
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

  // Staggered outward break-out (outer edge & sparkles lift off cleanly first)
  float radialNorm = clamp(length(aTargetPos.xy) / 9.2, 0.0, 1.0);
  float breakDelay = (1.0 - radialNorm) * 0.3 + aSeed.x * 0.14;
  float breakT = smoother((uBreak - breakDelay) / 0.56);

  // Staggered brightness & structure arrival with crisp settling deceleration
  float asmDelay = aSeed.y * 0.38;
  float asmLinear = clamp((uAssemble - asmDelay) / 0.62, 0.0, 1.0);
  float asmT = 1.0 - pow(1.0 - asmLinear, 3.0);

  float ph = aSeed.x * 6.2831853;
  vec3 flatPos = vec3(aTargetPos.x, aTargetPos.y, 0.02);

  // Sweeping 3D ribbon vortex flight
  vec3 vortex = aSwirlPos;
  float swirlAngle = (uTime * 0.46 + breakT * 1.35 - asmT * 1.35) * (aSeed.z > 0.5 ? 1.0 : -1.0) * 0.55 * motionScale;
  float csV = cos(swirlAngle);
  float snV = sin(swirlAngle);
  vortex.xz = mat2(csV, -snV, snV, csV) * vortex.xz;
  vortex.y += sin(uTime * 1.35 + ph + vortex.x * 0.28) * 0.6 * motionScale;
  vortex.x += cos(uTime * 1.1 + ph * 1.3 + vortex.y * 0.24) * 0.42 * motionScale;

  // Crisp subtle 3D relief depth once assembled
  vec3 finalPos = vec3(aTargetPos.x, aTargetPos.y, aTargetPos.z * uFinishGlow * 0.72);

  vec3 pos = mix(flatPos, vortex, breakT);
  float midArc = sin(asmT * 3.14159265) * 1.2 * motionScale;
  vec3 assembledLerp = mix(vortex, finalPos, asmT);
  assembledLerp.z += midArc * (0.35 + aSeed.x * 0.7);
  assembledLerp.y += sin(asmT * 3.14159265) * (aSeed.x - 0.5) * 1.2 * motionScale;
  pos = mix(pos, assembledLerp, float(uAssemble > 0.001));

  // Subtle depth parallax & gentle living breath
  pos.xy += uParallax * (0.09 + pos.z * 0.14) * motionScale;
  pos.z += sin(uTime * 0.75 + aTargetPos.x * 0.35 + aTargetPos.y * 0.25) * 0.045 * uFinishGlow * motionScale;

  vec4 mvCenter = modelViewMatrix * vec4(pos, 1.0);

  // Rotate freely during flight, lock cleanly upright (0 rad) when assembled so every D & G is razor-legible
  float flightEnv = breakT * (1.0 - asmT);
  float spin = (aSeed.x - 0.5) * 3.0 * flightEnv + sin(uTime * 1.5 + ph) * 1.0 * flightEnv * motionScale;
  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rotQuad = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);

  // Tighter non-muddy mosaic sizing so individual D/G letters stay crisp AND photo likeness reads clearly
  float dotScale = aMeta.x * 0.62;
  float flightScale = aMeta.x * (1.42 + 0.45 * aSeed.x);
  float finalScale = aMeta.x * (0.96 + aMeta.z * 0.18 + aSeed.w * 0.08);
  float size = mix(dotScale, flightScale, uGlyphMix * flightEnv + smoothstep(0.0, 0.5, breakT) * 0.5);
  size = mix(size, finalScale, asmT);
  mvCenter.xy += rotQuad * size;

  gl_Position = projectionMatrix * mvCenter;

  // Soft diagonal moonlight sheen sweeping across finished portrait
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

  // Phase 2: crisp glowing pixel spark
  vec2 centered = vUv - 0.5;
  float dotDist = length(centered) * 2.0;
  float dotMask = smoothstep(1.0, 0.18, dotDist);

  // Phase 3-6: razor-sharp D or G letter from our atlas (R: crisp stroke, G: delicate frost halo)
  float idx = floor(mod(vGlyph + 0.5, uAtlasGrid.x * uAtlasGrid.y));
  float colIdx = mod(idx, uAtlasGrid.x);
  float rowIdx = floor(idx / uAtlasGrid.x);
  vec2 cellSize = 1.0 / uAtlasGrid;
  vec2 atlasUv = vec2(
    (colIdx + clamp(vUv.x, 0.01, 0.99)) * cellSize.x,
    (uAtlasGrid.y - 1.0 - rowIdx + clamp(vUv.y, 0.01, 0.99)) * cellSize.y
  );
  vec3 atlasSample = texture2D(uAtlas, atlasUv).rgb;
  // Boost stroke edge crispness slightly so letters never look muddy
  float core = smoothstep(0.14, 0.72, atlasSample.r);
  float halo = atlasSample.g;

  float shapeCore = mix(dotMask, core, vGlyphMix);
  // Subtle halo kept tight so facial features & eyes stay razor-sharp
  float shapeHalo = mix(dotMask * 0.35, halo * 0.18, vGlyphMix);

  float alpha = clamp(shapeCore * 1.08 + shapeHalo, 0.0, 1.0) * vAlpha;
  if (alpha < 0.035) discard;

  // Rich true-color photography with subtle winter sheen on highlights & diagonal sweep
  vec3 baseCol = vColor * (0.94 + 0.16 * vSparkle);
  vec3 edgeBoost = mix(baseCol, baseCol * 1.14 + vec3(0.03), vEdge * 0.45);
  vec3 highlightPearl = mix(edgeBoost, vec3(0.92, 0.97, 1.0), 0.12 * vFinish * smoothstep(0.75, 1.0, vLum));
  vec3 outColor = highlightPearl + vec3(0.78, 0.92, 1.0) * vSheenHit * 0.42;

  gl_FragColor = vec4(outColor, alpha);
}
`;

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
  }) => void;
  setParallax: (x: number, y: number) => void;
  dispose: () => void;
}

/**
 * Finale Image Reconstruction Scene (single-draw-call GPU InstancedBufferGeometry).
 * Transforms the uploaded/selected photo (defaults to the DGversary team photo)
 * through: Original Photo -> Pixel Sparks -> D & G Characters -> Swirling Flight ->
 * High-Clarity D & G Typography Reconstruction with subtle moonlight sheen.
 */
export function createFinaleImageScene(
  atlasTexture: THREE.Texture,
  maxCols: number
): FinaleImageSceneHandle {
  const group = new THREE.Group();
  group.visible = false;

  // Rounded frosted arctic backing plate (delicate contrast bed so pure D/G letters pop crisply)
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

  // Original photo plane (dissolves completely to alpha=0, leaving 100% pure D & G glyphs!)
  const photoGeo = new THREE.PlaneGeometry(1, 1);
  const photoMat = new THREE.ShaderMaterial({
    vertexShader: PHOTO_VERT,
    fragmentShader: PHOTO_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPhoto: { value: null },
      uOpacity: { value: 0 },
      uDissolve: { value: 0 },
      uTime: { value: 0 },
    },
  });
  const photoMesh = new THREE.Mesh(photoGeo, photoMat);
  photoMesh.position.set(0, 0.35, 0.08);
  photoMesh.renderOrder = 1;
  group.add(photoMesh);

  // GPU D/G particle reconstruction mesh (normal alpha blending for crisp photographic likeness!)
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
    backingMesh.scale.set(w + 0.52, h + 0.52, 1);
    return { w, h };
  };

  const buildFromImage = (img: HTMLImageElement) => {
    if (disposed) return;

    aspect = Math.max(
      0.45,
      Math.min(2.2, (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height))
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

    const cols = maxCols;
    const rows = Math.max(32, Math.round(cols / aspect));
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, cols, rows);
    const rgba = ctx.getImageData(0, 0, cols, rows).data;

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
    // Balanced tighter glyph pitch so individual D/G strokes stay crisp & zero-mush!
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

        const wz = l * 0.36 + edge * 0.18 - 0.16;
        targetPos[i * 3] = wx;
        targetPos[i * 3 + 1] = wy;
        targetPos[i * 3 + 2] = wz;

        const arm = i % 3;
        const r = 2.8 + Math.pow(rng(), 0.65) * 9.8;
        const ang = arm * ((Math.PI * 2) / 3) + r * 0.5 + (rng() - 0.5) * 1.25;
        swirlPos[i * 3] = Math.cos(ang) * r * 1.35;
        swirlPos[i * 3 + 1] = (rng() - 0.5) * 8.4 + Math.sin(ang * 2.0) * 1.5;
        swirlPos[i * 3 + 2] = Math.sin(ang) * r * 0.65;

        // Subtle S-curve contrast + vibrancy lift so faces, red/green dresses, golden arch & DG plaque pop
        const p = i * 4;
        let sr = rgba[p] / 255;
        let sg = rgba[p + 1] / 255;
        let sb = rgba[p + 2] / 255;
        const avg = (sr + sg + sb) / 3;
        const satBoost = 1.18;
        sr = avg + (sr - avg) * satBoost;
        sg = avg + (sg - avg) * satBoost;
        sb = avg + (sb - avg) * satBoost;

        const toneCurve = (v: number) => {
          const c = Math.max(0, Math.min(1, v));
          return Math.min(1, Math.pow(c, 0.88) * 1.06 + 0.03);
        };
        colors[i * 3] = toneCurve(sr);
        colors[i * 3 + 1] = toneCurve(sg);
        colors[i * 3 + 2] = toneCurve(sb);

        meta[i * 4] = glyphBase;
        meta[i * 4 + 1] = 0;
        meta[i * 4 + 2] = l;
        // Strict crisp checkerboard alternation so every region clearly reads D & G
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

  const setImage = (url: string) => {
    const token = ++currentToken;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (token === currentToken && !disposed) buildFromImage(img);
    };
    img.src = url;
  };

  setImage(DEFAULT_FINALE_IMAGE);

  return {
    group,
    setImage,
    update: (params) => {
      const show = params.opacity > 0.004 && geo.instanceCount > 0;
      group.visible = show;
      if (!show) return;

      photoMesh.visible = params.photoOpacity > 0.004 && params.photoDissolve < 0.996;
      photoMat.uniforms.uTime.value = params.globalTime;
      photoMat.uniforms.uOpacity.value = params.photoOpacity * params.opacity;
      photoMat.uniforms.uDissolve.value = params.photoDissolve;

      // Hide backing box gracefully during free vortex flight so D/G particles soar across open sky
      const backingVis = Math.max(
        params.photoOpacity * 0.75,
        params.finishGlow * 0.96
      );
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
      backingGeo.dispose();
      backingMat.dispose();
      photoGeo.dispose();
      photoMat.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
