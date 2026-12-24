import { DG_COLORS } from '@/config/experience';
import { hexToRgb, lerpRgb } from './particleSampler';

export type DGArtworkPaletteMode = 'royal' | 'gold' | 'festiveColor';

export interface DGArtworkGlyph {
  nx: number;
  ny: number;
  char: 'D' | 'G';
  color: string;
  sizeRatio: number; // relative to min(width, height)
  isEdge: boolean;
  alpha: number;
}

export interface DGArtworkResult {
  glyphs: DGArtworkGlyph[];
  aspect: number;
  sourceWidth: number;
  sourceHeight: number;
  previewDataUrl: string;
  originalDataUrl: string;
}

export interface ImageProcessOptions {
  paletteMode: DGArtworkPaletteMode;
  density: number; // 0.35 .. 1.0 (maps to ~700 .. 2800 glyphs)
}

function rgbCss(rgb: [number, number, number]): string {
  const r = Math.round(Math.max(0, Math.min(1, rgb[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgb[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgb[2])) * 255);
  return `rgb(${r},${g},${b})`;
}

const DEEP_BLUE = hexToRgb('#1E4D6B');
const ICE_BLUE = hexToRgb(DG_COLORS.iceBlue);
const GLACIER = hexToRgb(DG_COLORS.glacierCyan);
const BOREALIS = hexToRgb(DG_COLORS.borealisTeal);
const SNOW = hexToRgb(DG_COLORS.snow);
const BERRY = hexToRgb(DG_COLORS.redBright);
const SHADOW_BLUE: [number, number, number] = [0.14, 0.3, 0.44];

function mapWinterColor(
  lum: number,
  rOrig: number,
  gOrig: number,
  bOrig: number,
  isEdge: boolean,
  mode: DGArtworkPaletteMode
): string {
  if (mode === 'gold') {
    // Diamond Ice monochrome
    if (isEdge && lum > 0.28) return rgbCss(lerpRgb(GLACIER, SNOW, 0.72));
    return rgbCss(
      lum < 0.45
        ? lerpRgb(SHADOW_BLUE, ICE_BLUE, lum / 0.45)
        : lerpRgb(ICE_BLUE, SNOW, (lum - 0.45) / 0.55)
    );
  }

  const orig: [number, number, number] = [rOrig / 255, gOrig / 255, bOrig / 255];

  if (mode === 'festiveColor') {
    const tinted = lerpRgb(orig, GLACIER, isEdge ? 0.34 : 0.14);
    return rgbCss([tinted[0] * 1.1, tinted[1] * 1.12, tinted[2] * 1.15]);
  }

  // Glacial Frost winter palette (preserves warm red/berry highlights)
  const isWarmRed = orig[0] > orig[1] * 1.3 && orig[0] > orig[2] * 1.25 && orig[0] > 0.3;
  if (isWarmRed && lum > 0.18) {
    return rgbCss(lerpRgb(BERRY, SNOW, isEdge ? 0.3 : 0.1));
  }
  if (isEdge) {
    return rgbCss(lerpRgb(ICE_BLUE, SNOW, Math.min(1, lum * 0.8 + 0.22)));
  }
  if (lum < 0.35) {
    return rgbCss(lerpRgb(DEEP_BLUE, BOREALIS, (lum / 0.35) * 0.65));
  }
  if (lum < 0.68) {
    return rgbCss(lerpRgb(BOREALIS, ICE_BLUE, (lum - 0.35) / 0.33));
  }
  return rgbCss(lerpRgb(ICE_BLUE, SNOW, (lum - 0.68) / 0.32));
}

/**
 * Fast, zero-shadowBlur Canvas 2D renderer for D & G typography artwork.
 * Renders ~1,000-2,800 glyphs in a few milliseconds on any device.
 */
export function renderDGArtworkToCanvas(
  artwork: DGArtworkResult,
  targetWidth = 800,
  includeWatermark = false
): HTMLCanvasElement {
  const height = Math.max(240, Math.round(targetWidth / artwork.aspect));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean lightweight arctic gradient background
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0C253E');
  grad.addColorStop(0.55, '#123352');
  grad.addColorStop(1, '#071422');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, targetWidth, height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const baseDim = Math.min(targetWidth, height);
  // Group font changes into 3 discrete size buckets so Canvas skips costly font parsing per glyph
  const smallPx = Math.max(7, Math.round(baseDim * 0.015));
  const medPx = Math.max(9, Math.round(baseDim * 0.02));
  const largePx = Math.max(11, Math.round(baseDim * 0.025));

  const fonts = [
    `600 ${smallPx}px Georgia, serif`,
    `600 ${medPx}px Georgia, serif`,
    `700 ${largePx}px Georgia, serif`,
  ];

  let lastFontBucket = -1;
  let lastAlphaBucket = -1;
  const glyphs = artwork.glyphs;

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const fontBucket = g.isEdge ? 2 : g.sizeRatio > 0.018 ? 1 : 0;
    if (fontBucket !== lastFontBucket) {
      ctx.font = fonts[fontBucket];
      lastFontBucket = fontBucket;
    }

    const alphaBucket = Math.round(g.alpha * 5);
    if (alphaBucket !== lastAlphaBucket) {
      ctx.globalAlpha = Math.max(0.25, Math.min(1, alphaBucket / 5));
      lastAlphaBucket = alphaBucket;
    }

    ctx.fillStyle = g.color;
    ctx.fillText(g.char, g.nx * targetWidth, g.ny * height);
  }

  ctx.globalAlpha = 1;
  if (includeWatermark) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${Math.max(12, Math.round(targetWidth * 0.018))}px Georgia, serif`;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
    ctx.fillText(
      'DG  •  Christmas, Written in D & G.',
      targetWidth - targetWidth * 0.03,
      height - height * 0.03
    );
  }

  return canvas;
}

/**
 * Lightweight, synchronous-fast Canvas-based Image -> D/G Typography Artwork processor.
 * Uses compact resolution, fast 2-tap edge detection, and capped glyph count for zero lag.
 */
export async function processImageToDGArtwork(
  imageSrc: string,
  options: ImageProcessOptions
): Promise<DGArtworkResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = imageSrc;
  });

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const aspect = Math.max(0.45, Math.min(2.4, origW / Math.max(1, origH)));

  // Reduced sampling grid for instant processing & crisp readable D/G letters
  const cols = Math.round(32 + options.density * 30); // 42..62 columns -> ~1,100..2,800 max glyphs
  const rows = Math.max(22, Math.round(cols / aspect));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
  sCtx.drawImage(img, 0, 0, cols, rows);
  const rgba = sCtx.getImageData(0, 0, cols, rows).data;

  // Compact original preview data URL (capped at 720px max side)
  const prevMax = 720;
  const origCanvas = document.createElement('canvas');
  origCanvas.width = aspect >= 1 ? prevMax : Math.round(prevMax * aspect);
  origCanvas.height = aspect >= 1 ? Math.round(prevMax / aspect) : prevMax;
  origCanvas.getContext('2d')!.drawImage(img, 0, 0, origCanvas.width, origCanvas.height);
  const originalDataUrl = origCanvas.toDataURL('image/jpeg', 0.86);

  // Fast luminance array for cheap 2-tap edge check
  const total = cols * rows;
  const lum = new Float32Array(total);
  let minL = 1;
  let maxL = 0;
  for (let i = 0; i < total; i++) {
    const l = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    lum[i] = l;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
  }
  const span = Math.max(0.1, maxL - minL);
  for (let i = 0; i < total; i++) {
    lum[i] = (lum[i] - minL) / span;
  }

  const glyphs: DGArtworkGlyph[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const l = lum[idx];
      const dx = x < cols - 1 ? Math.abs(lum[idx + 1] - l) : 0;
      const dy = y < rows - 1 ? Math.abs(lum[idx + cols] - l) : 0;
      const isEdge = dx + dy > 0.2;

      // Skip deep background darks so silhouette reads crisply & glyph count stays low
      if (!isEdge && l < 0.12) continue;

      const p = idx * 4;
      const color = mapWinterColor(l, rgba[p], rgba[p + 1], rgba[p + 2], isEdge, options.paletteMode);

      glyphs.push({
        nx: (x + 0.5) / cols,
        ny: (y + 0.5) / rows,
        char: (x + y) % 2 === 0 ? 'D' : 'G',
        color,
        sizeRatio: isEdge ? 0.022 : 0.014 + l * 0.008,
        isEdge,
        alpha: isEdge ? 1 : 0.45 + l * 0.55,
      });
    }
  }

  const result: DGArtworkResult = {
    glyphs,
    aspect,
    sourceWidth: origW,
    sourceHeight: origH,
    previewDataUrl: '',
    originalDataUrl,
  };

  const previewCanvas = renderDGArtworkToCanvas(result, 800, false);
  result.previewDataUrl = previewCanvas.toDataURL('image/png');
  return result;
}

/**
 * Generates a lightweight built-in winter sample (moon & frosted pine silhouette) for instant testing.
 */
export function createSampleHolidayImageDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 480;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createRadialGradient(240, 210, 30, 240, 240, 290);
  bg.addColorStop(0, '#2B5B82');
  bg.addColorStop(0.65, '#102C47');
  bg.addColorStop(1, '#071422');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 480, 480);

  ctx.beginPath();
  ctx.arc(240, 148, 72, 0, Math.PI * 2);
  ctx.fillStyle = '#DCF0FF';
  ctx.fill();

  ctx.fillStyle = '#2B729E';
  const tiers = [
    { y: 102, w: 60, h: 80 },
    { y: 156, w: 96, h: 100 },
    { y: 222, w: 136, h: 112 },
    { y: 296, w: 170, h: 110 },
  ];
  for (const t of tiers) {
    ctx.beginPath();
    ctx.moveTo(240, t.y);
    ctx.lineTo(240 - t.w, t.y + t.h);
    ctx.lineTo(240 + t.w, t.y + t.h);
    ctx.closePath();
    ctx.fill();
  }

  const baubles = [
    [214, 194], [270, 226], [198, 280], [280, 310], [236, 344], [170, 366], [310, 374],
  ];
  baubles.forEach(([x, y], idx) => {
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = idx % 2 === 0 ? '#7DD3FC' : '#E14A75';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 4, y - 4, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#F5FAFF';
    ctx.fill();
  });

  ctx.fillStyle = '#F5FAFF';
  ctx.fillRect(0, 410, 480, 70);
  return c.toDataURL('image/png');
}
