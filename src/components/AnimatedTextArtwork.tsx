'use client';

import React, { useEffect, useRef } from 'react';
import { DGArtworkResult } from '@/utils/imageProcessor';
import { createSeededRandom } from '@/utils/particleSampler';

interface AnimatedTextArtworkProps {
  artwork: DGArtworkResult;
  replayKey: number;
  onComplete?: () => void;
}

interface AnimParticle {
  char: 'D' | 'G';
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  arc: number;
  delay: number;
  phase: number;
  weight: 0 | 1 | 2;
  alpha: number;
  colors: string[]; // 5-step LUT (#CFEBFF -> exact target RGB)
  settled: boolean;
}

const LUT_LAST = 4;

/**
 * Lightweight, zero-lag HTML Canvas 2D animated text-assembly player.
 * Uses incremental `settledCanvas` stamping so characters already locked into place
 * cost only a single `drawImage` blit, keeping thousands of D & G characters silky smooth
 * on both desktop and mobile. Stops `requestAnimationFrame` cleanly at 100% completion.
 */
export function AnimatedTextArtwork({
  artwork,
  replayKey,
  onComplete,
}: AnimatedTextArtworkProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isMobile = window.innerWidth < 768;
    const maxSide = isMobile ? 560 : 880;
    const cw = artwork.aspect >= 1 ? maxSide : Math.max(240, Math.round(maxSide * artwork.aspect));
    const ch = artwork.aspect >= 1 ? Math.max(180, Math.round(maxSide / artwork.aspect)) : maxSide;

    canvas.width = cw;
    canvas.height = ch;

    const settledCanvas = document.createElement('canvas');
    settledCanvas.width = cw;
    settledCanvas.height = ch;
    const settledCtx = settledCanvas.getContext('2d');
    if (!settledCtx) return;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
    bgGrad.addColorStop(0, '#071524');
    bgGrad.addColorStop(0.5, '#091A2B');
    bgGrad.addColorStop(1, '#06111D');

    const cellW = cw / Math.max(1, artwork.cols);
    const cellH = ch / Math.max(1, artwork.rows);
    const cellSize = Math.min(cellW, cellH);

    const fonts = [
      `500 ${Math.max(7, Math.round(cellSize * 1.35))}px Georgia, serif`,
      `600 ${Math.max(9, Math.round(cellSize * 1.56))}px Georgia, serif`,
      `700 ${Math.max(11, Math.round(cellSize * 1.76))}px Georgia, serif`,
    ];

    const rng = createSeededRandom(202612 + replayKey);
    const glyphs = artwork.glyphs;
    const n = glyphs.length;
    const particles: AnimParticle[] = new Array(n);

    for (let i = 0; i < n; i++) {
      const g = glyphs[i];
      const targetX = g.nx * cw;
      const targetY = g.ny * ch;

      // Scattered organic starting point strictly inside canvas bounds
      const angle = rng() * Math.PI * 2;
      const rad = (0.12 + Math.pow(rng(), 0.72) * 0.88) * 0.46;
      const startX = Math.max(10, Math.min(cw - 10, cw * 0.5 + Math.cos(angle) * rad * cw));
      const startY = Math.max(10, Math.min(ch - 10, ch * 0.5 + Math.sin(angle) * rad * ch));

      const distFromCenter = Math.min(1, Math.hypot((g.nx - 0.5) * 1.5, (g.ny - 0.5) * 1.5));
      // Strong outlines & central facial features lock into place first (snappy stagger)
      const delay = Math.max(
        0,
        Math.min(0.32, (1 - g.edge) * 0.16 + distFromCenter * 0.11 + rng() * 0.08)
      );

      const colors: string[] = new Array(LUT_LAST + 1);
      colors[0] = '#CFEBFF';
      for (let s = 1; s < LUT_LAST; s++) {
        const k = s / LUT_LAST;
        colors[s] = `rgb(${Math.round(207 + (g.r - 207) * k)},${Math.round(235 + (g.g - 235) * k)},${Math.round(255 + (g.b - 255) * k)})`;
      }
      colors[LUT_LAST] = g.color;

      particles[i] = {
        char: g.char,
        startX,
        startY,
        targetX,
        targetY,
        arc: (rng() - 0.5) * (isMobile ? 28 : 48),
        delay,
        phase: rng() * Math.PI * 2,
        weight: g.weight,
        alpha: g.alpha,
        colors,
        settled: false,
      };
    }

    const reducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const totalDuration = reducedMotion ? 0.35 : 1.05;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    settledCtx.textAlign = 'center';
    settledCtx.textBaseline = 'middle';
    settledCtx.clearRect(0, 0, cw, ch);

    let elapsed = 0;
    let prev = performance.now();
    let rafId = 0;
    let disposed = false;

    const drawFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) * 0.001));
      prev = now;
      elapsed += dt;

      const p = Math.min(1, elapsed / totalDuration);

      // Stamp newly landed characters onto `settledCanvas` exactly ONCE
      let sWeight = -1;
      let sAlpha = -1;
      let sFill = '';
      for (let i = 0; i < n; i++) {
        const pt = particles[i];
        if (pt.settled) continue;
        const asmRaw = Math.max(0, Math.min(1, (p - pt.delay) / 0.62));
        if (asmRaw >= 0.995 || p >= 1) {
          if (pt.weight !== sWeight) {
            settledCtx.font = fonts[pt.weight];
            sWeight = pt.weight;
          }
          const aB = Math.round(pt.alpha * 10);
          if (aB !== sAlpha) {
            settledCtx.globalAlpha = Math.max(0.22, Math.min(1, aB / 10));
            sAlpha = aB;
          }
          const col = pt.colors[LUT_LAST];
          if (col !== sFill) {
            settledCtx.fillStyle = col;
            sFill = col;
          }
          settledCtx.fillText(pt.char, pt.targetX, pt.targetY);
          pt.settled = true;
        }
      }

      // Draw background + all locked-in characters in one blit
      ctx.globalAlpha = 1;
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(settledCanvas, 0, 0);

      // Draw only remaining actively-flying characters
      if (p < 1) {
        let fWeight = -1;
        let fAlpha = -1;
        let fFill = '';
        const motionScale = reducedMotion ? 0.25 : 1.0;

        for (let i = 0; i < n; i++) {
          const pt = particles[i];
          if (pt.settled) continue;

          const asmRaw = Math.max(0, Math.min(1, (p - pt.delay) / 0.62));
          // Quintic ease-out for graceful magnetic snap onto exact pixel coordinate
          const inv = 1 - asmRaw;
          const ease = 1 - inv * inv * inv * inv * inv;

          const arcLift = Math.sin(ease * Math.PI) * pt.arc * motionScale;
          const x = pt.startX + (pt.targetX - pt.startX) * ease + arcLift * 0.35;
          const y = pt.startY + (pt.targetY - pt.startY) * ease - Math.abs(arcLift) * 0.25;

          const cIdx =
            asmRaw <= 0.08
              ? 0
              : asmRaw >= 0.92
                ? LUT_LAST
                : Math.round(((asmRaw - 0.08) / 0.84) * LUT_LAST);
          const col = pt.colors[cIdx];
          if (col !== fFill) {
            ctx.fillStyle = col;
            fFill = col;
          }

          if (pt.weight !== fWeight) {
            ctx.font = fonts[pt.weight];
            fWeight = pt.weight;
          }

          const aVal = Math.max(0.28, (0.48 + ease * 0.52) * pt.alpha);
          const aB = Math.round(aVal * 10);
          if (aB !== fAlpha) {
            ctx.globalAlpha = aB / 10;
            fAlpha = aB;
          }

          ctx.fillText(pt.char, x, y);
        }

        ctx.globalAlpha = 1;
        rafId = requestAnimationFrame(drawFrame);
      } else {
        ctx.globalAlpha = 1;
        onCompleteRef.current?.();
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      settledCanvas.width = 0;
      settledCanvas.height = 0;
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [artwork, replayKey]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full object-contain"
      aria-label="Animated D and G typography artwork assembling from your photo"
    />
  );
}
