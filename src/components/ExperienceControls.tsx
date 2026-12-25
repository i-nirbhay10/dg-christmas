'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Wand2, UserPen, Check, X } from 'lucide-react';
import { EXPERIENCE_CONFIG, SCENES, StoryChapterId } from '@/config/experience';
import { AudioController } from './AudioController';
import { TopTimer } from './TopTimer';

interface ExperienceControlsProps {
  activeChapter: StoryChapterId;
  muted: boolean;
  volume: number;
  recipientName: string;
  onReplay: () => void;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
  onOpenUpload: () => void;
  onNameChange: (newName: string) => void;
}

export function ExperienceControls({
  activeChapter,
  muted,
  volume,
  recipientName,
  onReplay,
  onToggleMute,
  onVolumeChange,
  onOpenUpload,
  onNameChange,
}: ExperienceControlsProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(recipientName);

  const activeScene =
    SCENES.find((s) => s.id === activeChapter) ?? SCENES[0];

  const saveName = () => {
    const cleaned = draftName.trim().toUpperCase();
    onNameChange(cleaned || EXPERIENCE_CONFIG.defaultRecipientName);
    setEditingName(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.9, delay: 0.3 }}
      className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4 sm:p-7"
    >
      {/* Top Minimal Chrome */}
      <div className="pointer-events-auto flex items-center gap-3">
        <div className="glass-pill flex h-9 w-9 items-center justify-center rounded-full">
          <span className="font-display text-xs font-semibold tracking-wider ice-gradient-text">
            DG
          </span>
        </div>
        <div className="hidden sm:block">
          <p className="font-display text-[10px] tracking-[0.28em] text-[#BAE6FD]/90 uppercase">
            {activeScene.label}
          </p>
          <p className="font-editorial text-sm tracking-wide text-[#F5FAFF]/85">
            {activeScene.shortTitle}
          </p>
        </div>
      </div>

      {/* Centered Top Christmas Countdown Timer */}
      <div className="pointer-events-none fixed inset-x-0 top-16 flex justify-center px-4 md:top-7">
        <TopTimer />
      </div>

      {/* Right Controls: Name, Photo-to-DG Studio, Audio */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setDraftName(recipientName);
              setEditingName((prev) => !prev);
            }}
            aria-label="Edit recipient name"
            title="Customize Name"
            className="glass-pill flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium tracking-widest text-[#F5FAFF]/90 uppercase transition hover:border-[#BAE6FD]/60 hover:text-white"
          >
            <UserPen className="h-3.5 w-3.5 text-[#7DD3FC]" />
            <span className="hidden md:inline">Name</span>
          </button>

          <AnimatePresence>
            {editingName && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                className="glass-panel absolute right-0 top-12 z-40 w-64 rounded-2xl p-3.5"
              >
                <label className="mb-2 block text-[10px] tracking-[0.22em] text-[#BAE6FD] uppercase">
                  Greeting Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    maxLength={32}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveName();
                      if (e.key === 'Escape') setEditingName(false);
                    }}
                    placeholder="Your Name"
                    className="w-full rounded-lg border border-[#BAE6FD]/30 bg-[#071422]/75 px-2.5 py-1.5 text-xs tracking-wider text-[#F5FAFF] uppercase outline-none focus:border-[#7DD3FC]"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={saveName}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#BAE6FD] text-[#071422] transition hover:bg-white"
                    aria-label="Save name"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#BAE6FD]/25 text-[#F5FAFF]/75 hover:text-white"
                    aria-label="Cancel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Turn your photo into art"
          className="dg-cta-blink flex h-9 items-center gap-1.5 rounded-full border border-[#BAE6FD]/70 bg-gradient-to-r from-[#7DD3FC]/28 via-[#BAE6FD]/30 to-[#E8F5FF]/24 px-3.5 text-[11px] font-semibold tracking-[0.14em] text-[#F5FAFF] uppercase backdrop-blur-md transition hover:border-white hover:opacity-100 active:scale-[0.98]"
        >
          <Wand2 className="h-3.5 w-3.5 text-[#E8F5FF]" />
          <span className="hidden sm:inline">Turn Photo into Art</span>
          <span className="sm:hidden">Photo Art</span>
        </button>

        <button
          type="button"
          onClick={onReplay}
          aria-label="Replay experience"
          title="Replay from beginning"
          className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[#BAE6FD] transition hover:border-[#BAE6FD]/60 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <AudioController
          muted={muted}
          volume={volume}
          onToggleMute={onToggleMute}
          onVolumeChange={onVolumeChange}
        />
      </div>
    </motion.div>
  );
}

