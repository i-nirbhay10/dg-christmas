import { DG_COLORS } from '@/config/experience';
import { hexToRgb, lerpRgb } from './particleSampler';

export type DGArtworkPaletteMode = 'festiveColor' | 'royal' | 'gold';

export interface DGArtworkGlyph {
  col: number;
  row: number;
  nx: number;
  ny: number;
  char: 'D' | 'G';
  r: number;
  g: number;
  b: number;
  color: string;
  lum: number;
  edge: number; // 0..1 Sobel gradient strength
  isEdge: boolean;
  alpha: number;
  weight: 0 | 1 | 2; // 0 = fine shadow, 1 = midtone, 2 = bold edge/highlight
}

export interface DGArtworkResult {
  glyphs: DGArtworkGlyph[];
  cols: number;
  rows: number;
  aspect: number;
  sourceWidth: number;
  sourceHeight: number;
  previewDataUrl: string;
  originalDataUrl: string;
  paletteMode: DGArtworkPaletteMode;
}

export interface ImageProcessOptions {
  paletteMode: DGArtworkPaletteMode;
  density: number; // 0.35 .. 1.0
}

function rgbCss(r: number, g: number, b: number): string {
  return `rgb(${Math.round(Math.max(0, Math.min(255, r)))},${Math.round(Math.max(0, Math.min(255, g)))},${Math.round(Math.max(0, Math.min(255, b)))})`;
}

const DEEP_BLUE = hexToRgb('#18405D');
const ICE_BLUE = hexToRgb(DG_COLORS.iceBlue);
const GLACIER = hexToRgb(DG_COLORS.glacierCyan);
const BOREALIS = hexToRgb(DG_COLORS.borealisTeal);
const SNOW = hexToRgb(DG_COLORS.snow);
const BERRY = hexToRgb(DG_COLORS.redBright);
const SHADOW_BLUE: [number, number, number] = [0.1, 0.24, 0.38];

function mapArtworkColor(
  lum: number,
  rOrig: number,
  gOrig: number,
  bOrig: number,
  edge: number,
  mode: DGArtworkPaletteMode
): { r: number; g: number; b: number; color: string } {
  const isEdge = edge > 0.26;

  if (mode === 'festiveColor') {
    // Faithful true-color recreation: preserves skin tones, eyes, clothing, pets & scene identity!
    // Gentle edge clarity boost without tinting subjects cyan.
    const boost = 1.0 + edge * 0.14;
    const r = Math.min(255, rOrig * boost + (isEdge ? 6 : 0));
    const g = Math.min(255, gOrig * boost + (isEdge ? 6 : 0));
    const b = Math.min(255, bOrig * boost + (isEdge ? 8 : 0));
    return { r, g, b, color: rgbCss(r, g, b) };
  }

  if (mode === 'gold') {
    // Diamond Ice monochrome gradient
    const rgb: [number, number, number] =
      isEdge && lum > 0.2
        ? lerpRgb(GLACIER, SNOW, Math.min(1, 0.55 + edge * 0.45))
        : lum < 0.42
          ? lerpRgb(SHADOW_BLUE, ICE_BLUE, lum / 0.42)
          : lerpRgb(ICE_BLUE, SNOW, (lum - 0.42) / 0.58);
    const r = rgb[0] * 255;
    const g = rgb[1] * 255;
    const b = rgb[2] * 255;
    return { r, g, b, color: rgbCss(r, g, b) };
  }

  // Glacial Frost winter palette (preserves warm reds/berries + crisp icy contours)
  const rN = rOrig / 255;
  const gN = gOrig / 255;
  const bN = bOrig / 255;
  const isWarmRed = rN > gN * 1.28 && rN > bN * 1.22 && rN > 0.26;
  let rgb: [number, number, number];
  if (isWarmRed && lum > 0.14) {
    rgb = lerpRgb(BERRY, SNOW, isEdge ? 0.26 : 0.06);
  } else if (isEdge) {
    rgb = lerpRgb(ICE_BLUE, SNOW, Math.min(1, lum * 0.72 + edge * 0.42));
  } else if (lum < 0.35) {
    rgb = lerpRgb(DEEP_BLUE, BOREALIS, (lum / 0.35) * 0.65);
  } else if (lum < 0.68) {
    rgb = lerpRgb(BOREALIS, ICE_BLUE, (lum - 0.35) / 0.33);
  } else {
    rgb = lerpRgb(ICE_BLUE, SNOW, (lum - 0.68) / 0.32);
  }
  const r = rgb[0] * 255;
  const g = rgb[1] * 255;
  const b = rgb[2] * 255;
  return { r, g, b, color: rgbCss(r, g, b) };
}

/**
 * Decodes uploaded images safely (handles phone EXIF orientation via `createImageBitmap`
 * when available, with `<img>` fallback across all browsers and JPG/JPEG/PNG/WebP).
 */
async function decodeImageSource(
  imageSrc: string
): Promise<{
  drawTarget: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function' && imageSrc.startsWith('data:')) {
    try {
      const resp = await fetch(imageSrc);
      const blob = await resp.blob();
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return {
        drawTarget: bmp,
        width: bmp.width,
        height: bmp.height,
        cleanup: () => bmp.close(),
      };
    } catch {
      // Fall through cleanly to standard Image element decoding
    }
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = imageSrc;
  });
  return {
    drawTarget: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => {},
  };
}

/**
 * Fast, crisp, zero-shadowBlur Canvas 2D renderer for D & G typography artwork.
 * Computes glyph sizing strictly from cell dimensions so every aspect ratio stays
 * razor-sharp with zero gaps, zero distortion, and faithful proportions.
 */
export function renderDGArtworkToCanvas(
  artwork: DGArtworkResult,
  targetWidth = 960,
  includeWatermark = false
): HTMLCanvasElement {
  const height = Math.max(180, Math.round(targetWidth / artwork.aspect));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean subtle winter dark backdrop so highlights & colors read vividly
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#071524');
  bg.addColorStop(0.5, '#091A2B');
  bg.addColorStop(1, '#06111D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, targetWidth, height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cellW = targetWidth / Math.max(1, artwork.cols);
  const cellH = height / Math.max(1, artwork.rows);
  const cellSize = Math.min(cellW, cellH);

  // 3 weight/size buckets tied strictly to actual grid cell size (eliminates gaps & overlaps!)
  const f0 = Math.max(5, Math.round(cellSize * 1.02));
  const f1 = Math.max(6, Math.round(cellSize * 1.18));
  const f2 = Math.max(7, Math.round(cellSize * 1.32));
  const fonts = [
    `500 ${f0}px Georgia, serif`,
    `600 ${f1}px Georgia, serif`,
    `700 ${f2}px Georgia, serif`,
  ];

  let lastWeight = -1;
  let lastAlphaBucket = -1;
  const glyphs = artwork.glyphs;

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (g.weight !== lastWeight) {
      ctx.font = fonts[g.weight];
      lastWeight = g.weight;
    }

    const alphaBucket = Math.round(g.alpha * 10);
    if (alphaBucket !== lastAlphaBucket) {
      ctx.globalAlpha = Math.max(0.22, Math.min(1, alphaBucket / 10));
      lastAlphaBucket = alphaBucket;
    }

    ctx.fillStyle = g.color;
    ctx.fillText(g.char, g.nx * targetWidth, g.ny * height);
  }

  ctx.globalAlpha = 1;
  if (includeWatermark) {
    const wmPx = Math.max(12, Math.round(Math.min(targetWidth, height) * 0.022));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${wmPx}px Georgia, serif`;
    ctx.fillStyle = 'rgba(7, 20, 34, 0.58)';
    ctx.fillRect(targetWidth - wmPx * 17.5, height - wmPx * 2.1, wmPx * 17.5, wmPx * 2.1);
    ctx.fillStyle = 'rgba(207, 235, 255, 0.9)';
    ctx.fillText(
      'DG  •  Christmas, Written in D & G.',
      targetWidth - wmPx * 0.8,
      height - wmPx * 0.55
    );
  }

  return canvas;
}

/**
 * High-accuracy client-side Image -> Animated D/G Typography Art analyzer.
 * - Preserves exact aspect ratio & EXIF orientation across JPG/JPEG/PNG/WebP.
 * - Applies 3x3 Sobel edge detection + gentle percentile contrast stretch so faces,
 *   eyes, hair, outlines, and fine object details remain unmistakably recognizable.
 * - Retains shadows cleanly (no hollow dark holes on eyes/hair/clothing).
 */
export async function processImageToDGArtwork(
  imageSrc: string,
  options: ImageProcessOptions
): Promise<DGArtworkResult> {
  const decoded = await decodeImageSource(imageSrc);
  try {
    const origW = Math.max(1, decoded.width);
    const origH = Math.max(1, decoded.height);
    const aspect = Math.max(0.25, Math.min(4.0, origW / origH));

    // Device-aware high-detail square-cell grid keeping processing instant & mobile-safe
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768;
    const minCols = isNarrow ? 38 : 48;
    const spanCols = isNarrow ? 30 : 48;
    // Scale long side carefully so tall portraits & wide panoramas share balanced detail
    const longCells = Math.round(minCols + options.density * spanCols); // mobile 48..78, desktop 64..96
    const cols = aspect >= 1 ? longCells : Math.max(24, Math.round(longCells * aspect));
    const rows = aspect >= 1 ? Math.max(24, Math.round(longCells / aspect)) : longCells;

    // Sample onto an offscreen canvas with deep winter fill so transparent PNGs never vanish
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true })!;
    sCtx.fillStyle = '#071422';
    sCtx.fillRect(0, 0, cols, rows);
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(decoded.drawTarget, 0, 0, cols, rows);
    const rgba = sCtx.getImageData(0, 0, cols, rows).data;
    sampleCanvas.width = 0;
    sampleCanvas.height = 0;

    // High-clarity original reference preview preserving exact aspect ratio (max side 960px)
    const prevMax = 960;
    const origCanvas = document.createElement('canvas');
    origCanvas.width = aspect >= 1 ? prevMax : Math.max(1, Math.round(prevMax * aspect));
    origCanvas.height = aspect >= 1 ? Math.max(1, Math.round(prevMax / aspect)) : prevMax;
    const oCtx = origCanvas.getContext('2d')!;
    oCtx.fillStyle = '#071422';
    oCtx.fillRect(0, 0, origCanvas.width, origCanvas.height);
    oCtx.drawImage(decoded.drawTarget, 0, 0, origCanvas.width, origCanvas.height);
    const originalDataUrl = origCanvas.toDataURL('image/jpeg', 0.88);
    origCanvas.width = 0;
    origCanvas.height = 0;

    // Luminance buffer + fast 256-bin histogram percentile stretch (p2..p98 prevents outlier crushing!)
    const total = cols * rows;
    const rawLum = new Float32Array(total);
    const hist = new Int32Array(256);
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const l = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
      rawLum[i] = l;
      hist[Math.min(255, Math.max(0, Math.round(l * 255)))]++;
    }

    const lowTarget = total * 0.02;
    const highTarget = total * 0.98;
    let acc = 0;
    let pLow = 0;
    let pHigh = 1;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc >= lowTarget) {
        pLow = b / 255;
        break;
      }
    }
    acc = 0;
    for (let b = 255; b >= 0; b--) {
      acc += hist[b];
      if (acc >= total - highTarget) {
        pHigh = b / 255;
        break;
      }
    }
    const span = Math.max(0.18, pHigh - pLow);
    const lum = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      lum[i] = Math.max(0, Math.min(1, (rawLum[i] - pLow) / span));
    }

    // 3x3 Sobel gradient operator captures crisp diagonal, curved & facial feature contours
    const glyphs: DGArtworkGlyph[] = new Array(total);
    let gCursor = 0;
    for (let y = 0; y < rows; y++) {
      const yU = Math.max(0, y - 1) * cols;
      const yM = y * cols;
      const yD = Math.min(rows - 1, y + 1) * cols;
      for (let x = 0; x < cols; x++) {
        const xL = Math.max(0, x - 1);
        const xR = Math.min(cols - 1, x + 1);

        const tl = lum[yU + xL], tc = lum[yU + x], tr = lum[yU + xR];
        const ml = lum[yM + xL],                   mr = lum[yM + xR];
        const bl = lum[yD + xL], bc = lum[yD + x], br = lum[yD + xR];

        const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const edge = Math.min(1, Math.hypot(gx, gy) * 0.65);
        const isEdge = edge > 0.24;

        const idx = yM + x;
        const l = lum[idx];
        const p = idx * 4;

        // Preserve every pixel including dark eyes, hair & shadows (no hollow facial cutouts!)
        const mapped = mapArtworkColor(l, rgba[p], rgba[p + 1], rgba[p + 2], edge, options.paletteMode);
        const weight: 0 | 1 | 2 = isEdge || l > 0.72 ? 2 : l > 0.34 ? 1 : 0;
        const alpha = isEdge
          ? 1
          : 0.34 + l * 0.64;

        glyphs[gCursor++] = {
          col: x,
          row: y,
          nx: (x + 0.5) / cols,
          ny: (y + 0.5) / rows,
          char: (x + y) % 2 === 0 ? 'D' : 'G',
          r: mapped.r,
          g: mapped.g,
          b: mapped.b,
          color: mapped.color,
          lum: l,
          edge,
          isEdge,
          alpha,
          weight,
        };
      }
    }

    const result: DGArtworkResult = {
      glyphs,
      cols,
      rows,
      aspect,
      sourceWidth: origW,
      sourceHeight: origH,
      previewDataUrl: '',
      originalDataUrl,
      paletteMode: options.paletteMode,
    };

    const previewWidth = aspect >= 1 ? 960 : Math.max(420, Math.round(960 * aspect));
    const previewCanvas = renderDGArtworkToCanvas(result, previewWidth, false);
    result.previewDataUrl = previewCanvas.toDataURL('image/png');
    previewCanvas.width = 0;
    previewCanvas.height = 0;
    return result;
  } finally {
    decoded.cleanup();
  }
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
  const url = c.toDataURL('image/png');
  c.width = 0;
  c.height = 0;
  return url;
}
