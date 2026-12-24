'use client';

import React, { useState, useRef, useCallback } from 'react';
import { X, Upload, Download, RotateCcw, Wand2, Play } from 'lucide-react';
import {
  DGArtworkPaletteMode,
  DGArtworkResult,
  createSampleHolidayImageDataUrl,
  processImageToDGArtwork,
  renderDGArtworkToCanvas,
} from '@/utils/imageProcessor';
import { AnimatedTextArtwork } from './AnimatedTextArtwork';

const PALETTE_OPTIONS: Array<{ id: DGArtworkPaletteMode; label: string; swatch: string }> = [
  { id: 'festiveColor', label: 'Original Color', swatch: 'from-[#5EEAD4] via-[#F4A261] to-[#F45B82]' },
  { id: 'royal', label: 'Glacial Frost', swatch: 'from-[#1E4D6B] via-[#7DD3FC] to-[#F5FAFF]' },
  { id: 'gold', label: 'Diamond Ice', swatch: 'from-[#4B82A8] via-[#BAE6FD] to-[#FFFFFF]' },
];

interface UploadExperienceProps {
  open: boolean;
  onClose: () => void;
  onImageSelected?: (url: string) => void;
}

export function UploadExperience({ open, onClose, onImageSelected }: UploadExperienceProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [artwork, setArtwork] = useState<DGArtworkResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [paletteMode, setPaletteMode] = useState<DGArtworkPaletteMode>('festiveColor');
  const [density, setDensity] = useState(0.75);
  const [splitPos, setSplitPos] = useState(0); // Start showing full animated assembly, drag to compare!
  const [animReplayKey, setAnimReplayKey] = useState(0);
  const [animDone, setAnimDone] = useState(false);

  const runPipeline = useCallback(
    async (dataUrl: string, mode: DGArtworkPaletteMode, densityVal: number) => {
      setProcessing(true);
      setAnimDone(false);
      setError(null);
      try {
        // Yield a frame so the analyzing indicator paints cleanly without freezing
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        const res = await processImageToDGArtwork(dataUrl, {
          paletteMode: mode,
          density: densityVal,
        });
        setArtwork(res);
        setSplitPos(0);
        setAnimReplayKey((k) => k + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to process image.');
      } finally {
        setProcessing(false);
      }
    },
    []
  );

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const valid = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!valid.includes(file.type.toLowerCase())) {
      setError('Please upload a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('Please select an image smaller than 20 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setSourceUrl(url);
      onImageSelected?.(url);
      runPipeline(url, paletteMode, density);
    };
    reader.onerror = () => setError('Could not read the selected file.');
    reader.readAsDataURL(file);
  };

  const handleTrySample = () => {
    const sampleUrl = createSampleHolidayImageDataUrl();
    setSourceUrl(sampleUrl);
    onImageSelected?.(sampleUrl);
    runPipeline(sampleUrl, paletteMode, density);
  };

  const handleReplayAnim = () => {
    setSplitPos(0);
    setAnimDone(false);
    setAnimReplayKey((k) => k + 1);
  };

  const handleRetry = () => {
    if (sourceUrl) runPipeline(sourceUrl, paletteMode, density);
  };

  const handleReset = () => {
    setSourceUrl(null);
    setArtwork(null);
    setError(null);
    setProcessing(false);
    setAnimDone(false);
    setSplitPos(0);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDownload = () => {
    if (!artwork) return;
    const exportW = artwork.aspect >= 1 ? 1440 : Math.max(720, Math.round(1440 * artwork.aspect));
    const exportCanvas = renderDGArtworkToCanvas(artwork, exportW, true);
    const link = document.createElement('a');
    link.download = `dg-animated-text-art-${paletteMode}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
    exportCanvas.width = 0;
    exportCanvas.height = 0;
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071422]/85 p-3 sm:p-6">
      <div className="glass-panel dg-scroll relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#BAE6FD]/22 px-5 py-4 sm:px-7">
          <div>
            <p className="font-display text-[10px] tracking-[0.3em] text-[#BAE6FD] uppercase">
              DG Frost Studio
            </p>
            <h2 className="font-display text-lg sm:text-xl tracking-wide text-[#F5FAFF]">
              Turn Your Photo into Art
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#BAE6FD]/30 text-[#F5FAFF]/80 transition hover:border-[#F5FAFF] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="dg-scroll flex-1 overflow-y-auto p-5 sm:p-7">
          {error && (
            <div className="mb-4 rounded-xl border border-[#F45B82]/65 bg-[#C82A55]/20 px-4 py-2.5 text-xs text-[#F5FAFF]">
              {error}
            </div>
          )}

          {/* Upload Dropzone */}
          {!sourceUrl && !processing && (
            <div className="flex flex-col items-center gap-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => inputRef.current?.click()}
                className={`flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center transition ${
                  dragging
                    ? 'border-[#F5FAFF] bg-[#7DD3FC]/15'
                    : 'border-[#BAE6FD]/38 bg-[#0E2740]/45 hover:border-[#BAE6FD]/80 hover:bg-[#0E2740]/65'
                }`}
              >
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#BAE6FD]/40 bg-[#7DD3FC]/12">
                  <Upload className="h-6 w-6 text-[#BAE6FD]" />
                </div>
                <p className="font-display text-base sm:text-lg tracking-wider text-[#F5FAFF]">
                  Transform any photo into glowing D &amp; G artwork
                </p>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-[#DCE8F5]/78">
                  Upload a portrait, family moment, or holiday snapshot to recreate it from
                  luminous <strong className="text-white">D</strong> and{' '}
                  <strong className="text-white">G</strong> characters — compare before &amp; after
                  and download instantly.
                </p>
                <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7DD3FC] to-[#E8F5FF] px-5 py-2.5 text-[11px] font-semibold tracking-[0.18em] text-[#071422] uppercase shadow-[0_0_24px_rgba(125,211,252,0.34)] transition hover:brightness-110">
                  <Upload className="h-3.5 w-3.5" />
                  Turn Your Photo into Art
                </span>
                <p className="mt-4 text-[10px] tracking-[0.25em] text-[#BAE6FD]/85 uppercase">
                  JPG • JPEG • PNG • WebP • 100% Private In Browser
                </p>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="hidden"
                />
              </div>

              <button
                type="button"
                onClick={handleTrySample}
                className="flex items-center gap-2 rounded-full border border-[#BAE6FD]/45 bg-[#7DD3FC]/12 px-5 py-2.5 text-xs tracking-[0.2em] text-[#E8F5FF] uppercase transition hover:bg-[#7DD3FC]/22"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Try With Winter Sample
              </button>
            </div>
          )}

          {/* Analyzing Notice */}
          {processing && (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <p className="font-display text-sm tracking-[0.24em] text-[#E8F5FF] uppercase">
                Analyzing Photo &amp; Extracting Contours…
              </p>
              <p className="text-xs text-[#DCE8F5]/65">
                Preserving proportions, colors, edges &amp; fine facial details
              </p>
            </div>
          )}

          {/* Animated Text Artwork + Before/After Slider */}
          {!processing && artwork && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#DCE8F5]/75">
                <span>
                  {animDone
                    ? 'Drag slider to compare original photo vs. D & G text artwork'
                    : 'Assembling D & G characters from your image…'}
                </span>
                <span>
                  {artwork.cols}×{artwork.rows} • {artwork.glyphs.length.toLocaleString()} D/G chars
                </span>
              </div>

              <div className="relative h-[46vh] min-h-[280px] max-h-[500px] w-full overflow-hidden rounded-2xl border border-[#BAE6FD]/28 bg-[#071422]">
                <div className="relative flex h-full w-full items-center justify-center overflow-hidden select-none">
                  {/* Live animated D & G text artwork reconstruction */}
                  <AnimatedTextArtwork
                    artwork={artwork}
                    replayKey={animReplayKey}
                    onComplete={() => {
                      setAnimDone(true);
                      setSplitPos((prev) => (prev === 0 ? 0 : prev));
                    }}
                  />

                  {/* Unmodified original photo revealed smoothly via before/after slider */}
                  {splitPos > 0.5 && (
                    <div
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                    >
                      <img
                        src={artwork.originalDataUrl}
                        alt="Original uploaded preview"
                        className="h-full w-full object-contain"
                        draggable={false}
                      />
                    </div>
                  )}

                  {splitPos > 0.5 && (
                    <div
                      className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#E8F5FF]"
                      style={{ left: `${splitPos}%` }}
                    >
                      <div className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#E8F5FF] bg-[#0E2740]/90 text-[10px] font-semibold text-[#E8F5FF]">
                        ↔
                      </div>
                    </div>
                  )}

                  <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-[#071422]/75 px-2.5 py-1 text-[10px] tracking-[0.2em] text-[#F5FAFF]/90 uppercase">
                    Original
                  </span>
                  <span className="pointer-events-none absolute right-3 top-3 rounded-full border border-[#BAE6FD]/35 bg-[#0E2740]/85 px-2.5 py-1 text-[10px] tracking-[0.2em] text-[#BAE6FD] uppercase">
                    DG Art
                  </span>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPos}
                    onChange={(e) => setSplitPos(parseFloat(e.target.value))}
                    aria-label="Before and after comparison slider"
                    className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                  />
                </div>
              </div>

              {/* Controls */}
              <div className="grid gap-4 rounded-2xl border border-[#BAE6FD]/20 bg-[#071422]/45 p-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
                <div className="flex flex-wrap items-center gap-2 lg:col-span-5">
                  {PALETTE_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPaletteMode(p.id);
                        if (sourceUrl) runPipeline(sourceUrl, p.id, density);
                      }}
                      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition ${
                        paletteMode === p.id
                          ? 'border-[#BAE6FD] bg-[#7DD3FC]/20 text-white'
                          : 'border-white/14 text-[#DCE8F5]/80 hover:border-[#BAE6FD]/45'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${p.swatch}`} />
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 lg:col-span-3">
                  <span className="shrink-0 text-[10px] tracking-[0.2em] text-[#DCE8F5]/65 uppercase">
                    Detail
                  </span>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.05}
                    value={density}
                    onChange={(e) => setDensity(parseFloat(e.target.value))}
                    onPointerUp={handleRetry}
                    aria-label="Artwork detail density"
                    className="dg-range w-full"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-4">
                  <button
                    type="button"
                    onClick={handleReplayAnim}
                    className="flex h-9 items-center gap-1.5 rounded-full border border-[#BAE6FD]/35 px-3 text-[11px] tracking-[0.12em] text-[#F5FAFF]/85 uppercase transition hover:border-[#BAE6FD]"
                    title="Replay assembly animation"
                  >
                    <Play className="h-3.5 w-3.5 text-[#7DD3FC]" />
                    Replay
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex h-9 items-center gap-1 rounded-full border border-white/18 px-3 text-[11px] tracking-[0.12em] text-[#DCE8F5]/75 uppercase transition hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    New
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7DD3FC] to-[#E8F5FF] px-4 text-[11px] font-semibold tracking-[0.14em] text-[#071422] uppercase transition hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
