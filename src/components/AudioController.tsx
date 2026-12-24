'use client';

import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AudioControllerProps {
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
}

export function AudioController({
  muted,
  volume,
  onToggleMute,
  onVolumeChange,
}: AudioControllerProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      <div className="glass-pill flex items-center gap-2 rounded-full px-3 py-2 transition-colors hover:border-[#BAE6FD]/60">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute Christmas music' : 'Mute Christmas music'}
          className="flex h-5 w-5 items-center justify-center text-[#BAE6FD] transition-transform hover:scale-110 focus:outline-none"
        >
          {muted || volume <= 0.01 ? (
            <VolumeX className="h-4 w-4 text-[#DCE8F5]/60" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 76, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex items-center overflow-hidden pr-1"
            >
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                aria-label="Music volume"
                className="dg-range w-full"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

