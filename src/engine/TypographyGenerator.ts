import * as THREE from 'three';
import {
  DGParticlePoint,
  sampleTextToParticles,
} from '@/utils/particleSampler';

export const ATLAS_GRID_COLS = 4;
export const ATLAS_GRID_ROWS = 2;

export interface DGAtlasHandle {
  texture: THREE.DataTexture | THREE.CanvasTexture;
  dispose: () => void;
  refreshFont: () => void;
}

function drawGlyphOntoCell(
  ctx: CanvasRenderingContext2D,
  glyphId: number,
  cx: number,
  cy: number,
  size: number,
  fontFamily: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';

  const big = Math.round(size * 0.72);
  const thin = Math.round(size * 0.68);

  switch (glyphId) {
    case 0: // Bold classic serif D
      ctx.font = `700 ${big}px ${fontFamily}`;
      ctx.fillText('D', 0, size * 0.03);
      break;
    case 1: // Bold classic serif G
      ctx.font = `700 ${big}px ${fontFamily}`;
      ctx.fillText('G', 0, size * 0.03);
      break;
    case 2: // Editorial thin D
      ctx.font = `400 ${thin}px "Cormorant Garamond", ${fontFamily}`;
      ctx.fillText('D', 0, size * 0.02);
      break;
    case 3: // Editorial thin G
      ctx.font = `400 ${thin}px "Cormorant Garamond", ${fontFamily}`;
      ctx.fillText('G', 0, size * 0.02);
      break;
    case 4: // Engraved outline D
      ctx.font = `700 ${big}px ${fontFamily}`;
      ctx.lineWidth = Math.max(4, size * 0.032);
      ctx.strokeText('D', 0, size * 0.03);
      break;
    case 5: // Engraved outline G
      ctx.font = `700 ${big}px ${fontFamily}`;
      ctx.lineWidth = Math.max(4, size * 0.032);
      ctx.strokeText('G', 0, size * 0.03);
      break;
    case 6: // Interlocked DG monogram ligature
      ctx.font = `700 ${Math.round(size * 0.44)}px ${fontFamily}`;
      ctx.fillText('D', -size * 0.145, -size * 0.02);
      ctx.fillText('G', size * 0.145, size * 0.045);
      // Subtle center hairline diamond framing D & G
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.29);
      ctx.lineTo(size * 0.29, 0);
      ctx.lineTo(0, size * 0.29);
      ctx.lineTo(-size * 0.29, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    case 7: // Crystalline 6-petal rosette strictly constructed from 3 D's & 3 G's
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.font = `700 ${Math.round(size * 0.34)}px ${fontFamily}`;
        ctx.fillText(i % 2 === 0 ? 'D' : 'G', 0, -size * 0.175);
        ctx.restore();
      }
      break;
    default:
      ctx.font = `700 ${big}px ${fontFamily}`;
      ctx.fillText('D', 0, size * 0.03);
      break;
  }

  ctx.restore();
}

function buildAtlasCanvas(fontFamily: string, cellSize: number, target?: HTMLCanvasElement): HTMLCanvasElement {
  const width = ATLAS_GRID_COLS * cellSize;
  const height = ATLAS_GRID_ROWS * cellSize;

  const coreCanvas = document.createElement('canvas');
  coreCanvas.width = width;
  coreCanvas.height = height;
  const coreCtx = coreCanvas.getContext('2d', { willReadFrequently: true })!;

  const midCanvas = document.createElement('canvas');
  midCanvas.width = width;
  midCanvas.height = height;
  const midCtx = midCanvas.getContext('2d', { willReadFrequently: true })!;

  const wideCanvas = document.createElement('canvas');
  wideCanvas.width = width;
  wideCanvas.height = height;
  const wideCtx = wideCanvas.getContext('2d', { willReadFrequently: true })!;

  const midBlur = Math.max(6, Math.round(cellSize * 0.055));
  const wideBlur = Math.max(14, Math.round(cellSize * 0.132));

  for (let i = 0; i < ATLAS_GRID_COLS * ATLAS_GRID_ROWS; i++) {
    const col = i % ATLAS_GRID_COLS;
    const row = Math.floor(i / ATLAS_GRID_COLS);
    const cx = col * cellSize + cellSize * 0.5;
    const cy = row * cellSize + cellSize * 0.5;

    // R channel: ultra-sharp core letter stroke
    drawGlyphOntoCell(coreCtx, i, cx, cy, cellSize, fontFamily);

    // G channel: tight smooth glow halo (works universally via shadowBlur)
    midCtx.save();
    midCtx.shadowColor = '#FFFFFF';
    midCtx.shadowBlur = midBlur;
    drawGlyphOntoCell(midCtx, i, cx, cy, cellSize, fontFamily);
    drawGlyphOntoCell(midCtx, i, cx, cy, cellSize, fontFamily);
    midCtx.restore();

    // B channel: wide atmospheric bloom aura
    wideCtx.save();
    wideCtx.shadowColor = '#FFFFFF';
    wideCtx.shadowBlur = wideBlur;
    drawGlyphOntoCell(wideCtx, i, cx, cy, cellSize, fontFamily);
    drawGlyphOntoCell(wideCtx, i, cx, cy, cellSize, fontFamily);
    wideCtx.restore();
  }

  const outCanvas = target ?? document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d')!;

  const coreData = coreCtx.getImageData(0, 0, width, height).data;
  const midData = midCtx.getImageData(0, 0, width, height).data;
  const wideData = wideCtx.getImageData(0, 0, width, height).data;
  const outImg = outCtx.createImageData(width, height);
  const dst = outImg.data;

  for (let p = 0; p < dst.length; p += 4) {
    dst[p] = coreData[p + 3];
    dst[p + 1] = midData[p + 3];
    dst[p + 2] = wideData[p + 3];
    dst[p + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);

  // Release temporary scratch canvases immediately
  coreCanvas.width = 0; coreCanvas.height = 0;
  midCanvas.width = 0; midCanvas.height = 0;
  wideCanvas.width = 0; wideCanvas.height = 0;
  return outCanvas;
}

/**
 * Creates a high-resolution multi-glyph D & G texture atlas packing:
 * - R: crisp glyph core
 * - G: medium inner bloom halo
 * - B: wide atmospheric glow
 */
export function createDGAtlasTexture(isMobile = false): DGAtlasHandle {
  const fontPrimary = '"Cinzel", Georgia, "Times New Roman", serif';
  const cellSize = isMobile ? 128 : 192;
  const cinzelLoadedOnInit =
    typeof document !== 'undefined' && document.fonts
      ? document.fonts.check('700 64px "Cinzel"')
      : true;
  const canvas = buildAtlasCanvas(fontPrimary, cellSize);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = isMobile ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = !isMobile;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  let disposed = false;

  const refreshFont = () => {
    if (disposed || typeof document === 'undefined') return;
    buildAtlasCanvas(fontPrimary, cellSize, canvas);
    texture.needsUpdate = true;
  };

  // Only rebuild once fonts load if Cinzel wasn't already ready on init (avoids mid-animation hitch!)
  if (!cinzelLoadedOnInit && typeof document !== 'undefined' && document.fonts) {
    document.fonts.ready
      .then(() => {
        if (!disposed && document.fonts.check('700 64px "Cinzel"')) {
          refreshFont();
        }
      })
      .catch(() => {});
  }

  return {
    texture,
    refreshFont,
    dispose: () => {
      disposed = true;
      canvas.width = 0;
      canvas.height = 0;
      texture.dispose();
    },
  };
}

/**
 * Generates D/G particle formations for text or emblem phrases.
 */
export function generateDGTypography(
  text: string,
  options?: {
    worldWidth?: number;
    worldHeight?: number;
    colorHex?: string;
    step?: number;
    defaultScale?: number;
    seed?: number;
  }
): DGParticlePoint[] {
  return sampleTextToParticles(text, {
    worldWidth: options?.worldWidth ?? 11.5,
    worldHeight: options?.worldHeight ?? 4.2,
    colorHex: options?.colorHex ?? '#BAE6FD',
    step: options?.step ?? 2,
    defaultScale: options?.defaultScale ?? 0.21,
    seed: options?.seed ?? 909,
  });
}

/**
 * Builds an extruded 3D geometric Shape for crisp 'D' or 'G' metallic accents.
 */
export function createExtrudedDGLetterGeometry(letter: 'D' | 'G', depth = 0.2): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();

  if (letter === 'D') {
    shape.moveTo(-0.36, -0.5);
    shape.lineTo(0.05, -0.5);
    shape.bezierCurveTo(0.45, -0.5, 0.56, -0.22, 0.56, 0.0);
    shape.bezierCurveTo(0.56, 0.24, 0.44, 0.5, 0.05, 0.5);
    shape.lineTo(-0.36, 0.5);
    shape.lineTo(-0.36, 0.42);
    shape.lineTo(-0.26, 0.4);
    shape.lineTo(-0.26, -0.4);
    shape.lineTo(-0.36, -0.42);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-0.09, -0.36);
    hole.lineTo(0.04, -0.36);
    hole.bezierCurveTo(0.3, -0.36, 0.37, -0.17, 0.37, 0.0);
    hole.bezierCurveTo(0.37, 0.17, 0.29, 0.36, 0.04, 0.36);
    hole.lineTo(-0.09, 0.36);
    hole.closePath();
    shape.holes.push(hole);
  } else {
    // Classic geometric serif C/G with crisp horizontal crossbar
    shape.moveTo(0.38, 0.32);
    shape.bezierCurveTo(0.24, 0.52, -0.08, 0.56, -0.3, 0.38);
    shape.bezierCurveTo(-0.52, 0.18, -0.52, -0.22, -0.28, -0.42);
    shape.bezierCurveTo(-0.06, -0.58, 0.28, -0.54, 0.42, -0.34);
    shape.lineTo(0.42, -0.02);
    shape.lineTo(0.1, -0.02);
    shape.lineTo(0.1, -0.14);
    shape.lineTo(0.26, -0.14);
    shape.lineTo(0.26, -0.3);
    shape.bezierCurveTo(0.14, -0.42, -0.06, -0.44, -0.2, -0.3);
    shape.bezierCurveTo(-0.34, -0.14, -0.34, 0.16, -0.18, 0.3);
    shape.bezierCurveTo(-0.04, 0.42, 0.18, 0.4, 0.28, 0.24);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.center();
  return geo;
}

