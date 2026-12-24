'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { EXPERIENCE_CONFIG } from '@/config/experience';
import { SceneManager, StoryUIState } from './SceneManager';
import { ExperienceControls } from './ExperienceControls';
import { UploadExperience } from './UploadExperience';
import { audioManager } from '@/utils/audioManager';
import { Sparkles, Wand2, ArrowRight } from 'lucide-react';

export function ChristmasExperience() {
  const [entered, setEntered] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const [storyState, setStoryState] = useState<StoryUIState>({
    chapter: 'opening',
    showTagline: false,
    showGreeting: false,
    showFinaleCaption: false,
  });
  const [finaleImageUrl, setFinaleImageUrl] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [recipientName, setRecipientName] = useState<string>(EXPERIENCE_CONFIG.defaultRecipientName);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const handleStoryStateChange = useCallback((next: StoryUIState) => {
    setStoryState(next);
  }, []);

  const handleContextLost = useCallback(() => {
    setWebglError(true);
  }, []);

  const handleEnter = () => {
    audioManager.unlock();
    audioManager.setVolume(volume);
    audioManager.setMuted(muted);
    audioManager.playMagicChime();
    setEntered(true);
  };

  const handleReplay = () => {
    audioManager.unlock();
    audioManager.restart();
    setReplayCount((c) => c + 1);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioManager.setMuted(next);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    if (val > 0.01 && muted) {
      setMuted(false);
      audioManager.setMuted(false);
    }
    audioManager.setVolume(val);
  };

  useEffect(() => {
    return () => {
      audioManager.dispose();
    };
  }, []);

  const showOpeningTagline = entered && storyState.showTagline;
  const showGreeting = entered && storyState.showGreeting;
  const showFinaleCaption = entered && storyState.showFinaleCaption;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#071422] select-none">
      {/* Live Real-Time Three.js WebGL Stage */}
      {!webglError ? (
        <SceneManager
          entered={entered}
          replayCount={replayCount}
          finaleImageUrl={finaleImageUrl}
          onStoryStateChange={handleStoryStateChange}
          onContextLost={handleContextLost}
        />
      ) : (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,#14395C_0%,#071422_78%)] p-8 text-center">
          <p className="font-display text-3xl ice-gradient-text tracking-[0.22em]">DG</p>
          <p className="mt-4 max-w-md text-sm text-[#F5FAFF]/80">
            WebGL hardware acceleration is unavailable on this device. You can still explore the
            Photo-to-DG Frost Typography Studio below.
          </p>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-6 rounded-full border border-[#BAE6FD]/60 bg-[#0E2740]/60 px-6 py-2.5 text-xs tracking-[0.22em] text-[#E8F5FF] uppercase backdrop-blur-md"
          >
            Open DG Frost Studio
          </button>
        </div>
      )}

      {/* Subtle Frosted Crystalline Edge Sheen Overlay */}
      <div className="frost-vignette pointer-events-none fixed inset-0 z-10" />

      {/* Minimal Opening Entry Curtain */}
      <AnimatePresence>
        {!entered && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 1.0, ease: [0.22, 1, 0.36, 1] } }}
            className="fixed inset-0 z-30 flex flex-col items-center justify-center px-6 text-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <div className="mb-6 flex items-center gap-3">
                <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#BAE6FD]/85" />
                <span className="font-display text-xs sm:text-sm tracking-[0.42em] text-[#BAE6FD] uppercase">
                  DG PRESENTS
                </span>
                <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#BAE6FD]/85" />
              </div>

              <h1 className="font-display ice-gradient-text frost-glow-text max-w-3xl text-3xl sm:text-5xl md:text-6xl font-medium leading-[1.15] tracking-[0.12em] uppercase">
                A Magical Winter Wonderland
              </h1>

              <p className="font-editorial mt-5 text-lg sm:text-2xl italic tracking-wide text-[#F5FAFF]/85">
                &ldquo;{EXPERIENCE_CONFIG.tagline}&rdquo;
              </p>

              <motion.button
                type="button"
                onClick={handleEnter}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                className="group relative mt-12 overflow-hidden rounded-full border border-[#BAE6FD]/65 bg-[#0F2C47]/55 px-10 py-4 text-xs sm:text-sm font-medium tracking-[0.32em] text-[#F5FAFF] uppercase shadow-[0_0_42px_rgba(125,211,252,0.28),inset_0_1px_0_rgba(245,250,255,0.3)] backdrop-blur-lg transition hover:border-[#F5FAFF] hover:shadow-[0_0_60px_rgba(125,211,252,0.5)]"
              >
                <span className="relative z-10 flex items-center gap-2.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#BAE6FD]" />
                  Enter The Experience
                </span>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#BAE6FD]/28 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              </motion.button>

              <p className="mt-5 text-[10px] tracking-[0.26em] text-[#DCE8F5]/55 uppercase">
                Best experienced with sound enabled • Real-time Winter WebGL
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Whisper Subtitle in Scene 01 */}
      <AnimatePresence>
        {showOpeningTagline && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 0.92, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.9 }}
            className="pointer-events-none fixed inset-x-0 bottom-14 sm:bottom-16 z-15 flex justify-center px-6 text-center"
          >
            <p className="font-editorial text-xl sm:text-2xl italic tracking-[0.06em] text-[#E8F5FF]/90 frost-glow-text">
              {EXPERIENCE_CONFIG.tagline}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scene 06 Final Greeting Luxury Typography Reveal (positioned cleanly under the DG Wreath Crest) */}
      <AnimatePresence>
        {showGreeting && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-[13vh] sm:bottom-[15vh] z-15 flex flex-col items-center px-6 text-center"
          >
            <h2 className="font-display ice-gradient-text frost-glow-text text-3xl sm:text-5xl md:text-6xl font-semibold tracking-[0.18em] uppercase">
              {EXPERIENCE_CONFIG.greetingTitle}
            </h2>

            <motion.p
              initial={{ opacity: 0, letterSpacing: '0.18em' }}
              animate={{ opacity: 1, letterSpacing: '0.3em' }}
              transition={{ duration: 1.3, delay: 0.35 }}
              className="font-display mt-3 text-lg sm:text-2xl md:text-3xl font-normal text-[#F5FAFF] drop-shadow-[0_0_24px_rgba(125,211,252,0.48)] uppercase"
            >
              {recipientName}
            </motion.p>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.2, delay: 0.7 }}
              className="font-editorial mt-3 text-xl sm:text-2xl italic text-[#BAE6FD]/95"
            >
              {EXPERIENCE_CONFIG.greetingSubtitle}
            </motion.p>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.8 }}
              transition={{ duration: 1.2, delay: 1.0 }}
              className="mt-1.5 text-[11px] tracking-[0.26em] text-[#DCE8F5]/75 uppercase"
            >
              {EXPERIENCE_CONFIG.greetingSignature}
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Minimal Top HUD */}
      {entered && (
        <ExperienceControls
          activeChapter={storyState.chapter}
          muted={muted}
          volume={volume}
          recipientName={recipientName}
          onReplay={handleReplay}
          onToggleMute={handleToggleMute}
          onVolumeChange={handleVolumeChange}
          onOpenUpload={() => setUploadOpen(true)}
          onNameChange={setRecipientName}
        />
      )}

      {/* Featured Photo-to-Art Callout once DG Team / Finale Image completes */}
      <AnimatePresence>
        {showFinaleCaption && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.9 }}
            className="pointer-events-none fixed inset-x-0 bottom-4 sm:bottom-6 z-15 flex justify-center px-4 sm:px-6"
          >
            <div className="pointer-events-auto glass-panel flex w-full max-w-lg flex-col items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-center sm:flex-row sm:px-5 sm:text-left">
              <div className="flex items-center gap-3">
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#BAE6FD]/45 bg-[#7DD3FC]/15 sm:flex">
                  <Wand2 className="h-4 w-4 text-[#BAE6FD]" />
                </div>
                <div>
                  <p className="font-display text-xs sm:text-sm font-medium tracking-[0.14em] text-[#F5FAFF] uppercase">
                    Turn Your Photo into Art
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#DCE8F5]/78">
                    Transform any photo into glowing D &amp; G winter artwork in seconds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="group/fin shrink-0 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7DD3FC] to-[#E8F5FF] px-4 py-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] text-[#071422] uppercase shadow-[0_0_22px_rgba(125,211,252,0.38)] transition hover:brightness-110 active:scale-[0.98]"
              >
                <span>Try It Yourself</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/fin:translate-x-0.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Photo -> DG Typography Artwork Modal Studio */}
      <UploadExperience
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onImageSelected={(url) => setFinaleImageUrl(url)}
      />
    </main>
  );
}

