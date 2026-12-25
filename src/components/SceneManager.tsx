'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import backdropVert from '@/shaders/backdrop.vert';
import backdropFrag from '@/shaders/backdrop.frag';
import {
  DG_COLORS,
  EXPERIENCE_CONFIG,
  StoryChapterId,
  detectQualityProfile,
} from '@/config/experience';
import { createDGAtlasTexture } from '@/engine/TypographyGenerator';
import { createDGParticles } from '@/engine/DGParticleEngine';
import { createSnowfall } from '@/engine/SnowfallSystem';
import { createHeroDGObjects } from '@/engine/HeroDGObjects';
import { buildOpeningFormations } from '@/scenes/OpeningScene';
import { buildChristmasTreeFormation } from '@/scenes/ChristmasTreeScene';
import { createReindeerScene } from '@/scenes/ReindeerScene';
import { createSantaScene } from '@/scenes/SantaScene';
import { createGiftScene } from '@/scenes/GiftScene';
import { buildFinalGreetingFormation } from '@/scenes/FinalGreetingScene';
import { createFinaleImageScene } from '@/scenes/FinaleImageScene';
import { audioManager } from '@/utils/audioManager';

export interface StoryUIState {
  chapter: StoryChapterId;
  showTagline: boolean;
  showGreeting: boolean;
  showFinaleCaption: boolean;
}

interface SceneManagerProps {
  entered: boolean;
  replayCount: number;
  finaleImageUrl?: string | null;
  onStoryStateChange: (state: StoryUIState) => void;
  onContextLost?: () => void;
}

type BeatId =
  | 'opening_awaken'
  | 'opening_to_tree'
  | 'tree_showcase'
  | 'tree_release'
  | 'reindeer_glide'
  | 'santa_flight'
  | 'greeting_form'
  | 'greeting_to_finale'
  | 'finale_image'
  | 'finale_dissolve';

interface StoryBeat {
  id: BeatId;
  chapter: StoryChapterId;
  morphFrom: string;
  morphTo: string;
  morphSpan: number; // natural pacing weight for transition completion
  holdSpan: number;  // serene breathing hold once formation settles
  swirlAmp: number;
  spread: number;
}

/**
 * Mathematically continuous C1/C2 chained morph sequence:
 * Every beat's `morphFrom` strictly equals the previous beat's completed `morphTo`,
 * guaranteeing zero attribute pops, zero hard cuts, and zero blank frames forever.
 */
const STORY_FLOW: readonly StoryBeat[] = [
  {
    id: 'greeting_form',
    chapter: 'greeting',
    morphFrom: 'opening_scatter',
    morphTo: 'greeting',
    morphSpan: 2.0,
    holdSpan: 2.6,
    swirlAmp: 2.1,
    spread: 0.38,
  },
  {
    id: 'greeting_to_finale',
    chapter: 'greeting',
    morphFrom: 'greeting',
    morphTo: 'opening_scatter',
    morphSpan: 1.5,
    holdSpan: 0.0,
    swirlAmp: 1.8,
    spread: 0.38,
  },
  {
    id: 'finale_image',
    chapter: 'greeting',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 3.8,
    holdSpan: 1.7,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'finale_dissolve',
    chapter: 'greeting',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 1.5,
    holdSpan: 0.0,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'opening_awaken',
    chapter: 'opening',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_genesis',
    morphSpan: 2.8,
    holdSpan: 1.3,
    swirlAmp: 0.72,
    spread: 0.3,
  },
  {
    id: 'opening_to_tree',
    chapter: 'tree',
    morphFrom: 'opening_genesis',
    morphTo: 'tree',
    morphSpan: 2.0,
    holdSpan: 0.1,
    swirlAmp: 2.4,
    spread: 0.36,
  },
  {
    id: 'tree_showcase',
    chapter: 'tree',
    morphFrom: 'tree',
    morphTo: 'tree',
    morphSpan: 0.01,
    holdSpan: 2.6,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'tree_release',
    chapter: 'reindeer',
    morphFrom: 'tree',
    morphTo: 'opening_scatter',
    morphSpan: 0.9,
    holdSpan: 0.0,
    swirlAmp: 2.0,
    spread: 0.34,
  },
  {
    id: 'reindeer_glide',
    chapter: 'reindeer',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 0.01,
    holdSpan: 3.8,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'santa_flight',
    chapter: 'santa',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 0.01,
    holdSpan: 6.4,
    swirlAmp: 0,
    spread: 0,
  },
] as const;

const STORY_BEAT_OFFSETS: number[] = [];
let storyTotalSum = 0;
for (let i = 0; i < STORY_FLOW.length; i++) {
  STORY_BEAT_OFFSETS.push(storyTotalSum);
  storyTotalSum += STORY_FLOW[i].morphSpan + STORY_FLOW[i].holdSpan;
}

/** Lightweight zero-re-render clock read by the top animation timer pill. */
export const storyClock = {
  elapsed: 0,
  total: storyTotalSum,
};

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Frame-rate-independent critically damped smoothing helper. */
function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Orchestrates the continuous, fluid Winter Wonderland WebGL experience.
 * Transitions progress naturally based on morph/transition completion with
 * damped camera choreography and uninterrupted monotonic snowfall.
 */
export function SceneManager({
  entered,
  replayCount,
  finaleImageUrl,
  onStoryStateChange,
  onContextLost,
}: SceneManagerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const enteredRef = useRef(entered);
  const onStoryStateRef = useRef(onStoryStateChange);
  onStoryStateRef.current = onStoryStateChange;
  const onContextLostRef = useRef(onContextLost);
  onContextLostRef.current = onContextLost;
  const triggerStartRef = useRef<(() => void) | null>(null);
  const setFinaleImageRef = useRef<((url: string) => void) | null>(null);
  const lastReplayRef = useRef(replayCount);

  useEffect(() => {
    if (finaleImageUrl) {
      setFinaleImageRef.current?.(finaleImageUrl);
    }
  }, [finaleImageUrl]);

  useEffect(() => {
    const wasEntered = enteredRef.current;
    enteredRef.current = entered;
    if (entered && !wasEntered) {
      triggerStartRef.current?.();
    }
  }, [entered]);

  useEffect(() => {
    if (replayCount !== lastReplayRef.current) {
      lastReplayRef.current = replayCount;
      if (enteredRef.current) {
        triggerStartRef.current?.();
      }
    }
  }, [replayCount]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const easeSine = gsap.parseEase('sine.inOut');

    // Create renderer first (antialias: false eliminates 4x MSAA bandwidth tax on additive glowing quads!)
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onContextLostRef.current?.();
      return;
    }

    // Inspect actual GPU hardware so integrated/legacy/software GPUs never run discrete-desktop counts
    const gl = renderer.getContext();
    let gpuRendererStr = '';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        gpuRendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      }
    } catch {
      gpuRendererStr = '';
    }
    const isSoftwareGpu = /swiftshader|llvmpipe|software|mesa offscreen|basic render/i.test(gpuRendererStr);
    const isWeakGpu = /intel.*(hd|uhd|iris|gma)|adreno\s*\(tm\)\s*[2345]|adreno\s*\(tm\)\s*6[01]|mali-[4gt]|mali-g[35]|powervr|videocore/i.test(
      gpuRendererStr
    );
    const quality = detectQualityProfile(reducedMotion, {
      renderer: gpuRendererStr,
      isSoftware: isSoftwareGpu,
      isWeakGpu,
    });
    const isLightTier = quality.isMobile || quality.tier !== 'high';

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setPixelRatio(quality.maxDpr);
    renderer.setSize(initW, initH);
    renderer.setClearColor(new THREE.Color(DG_COLORS.midnight), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onContextLostRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      EXPERIENCE_CONFIG.cameraFov,
      initW / initH,
      0.1,
      120
    );
    camera.position.set(0, 0.25, EXPERIENCE_CONFIG.baseCameraZ + 1.2);

    // Crisp moonlight & ice rim lighting for extruded 3D chrome-silver D & G accents
    const amb = new THREE.AmbientLight('#4DA6D6', 1.15);
    const key = new THREE.DirectionalLight('#F5FAFF', 2.6);
    key.position.set(7, 10, 10);
    const rim = new THREE.DirectionalLight('#7DD3FC', 1.65);
    rim.position.set(-7, -2, 6);
    scene.add(amb, key, rim);

    // 1) Volumetric Arctic Twilight & Frost Backdrop Shader
    const backdropGeo = new THREE.PlaneGeometry(2, 2);
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: backdropVert,
      fragmentShader: backdropFrag,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uAccent: { value: new THREE.Color(DG_COLORS.borealisTeal) },
        uAuroraIntensity: { value: 1.0 },
        uWarmth: { value: 0.25 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uTransitionFog: { value: 0 },
        uAuroraPulse: { value: 0 },
        uFrostBloom: { value: 0 },
        uBeatPulse: { value: 0 },
        uAudioEnergy: { value: 0 },
      },
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.renderOrder = -10;
    backdropMesh.frustumCulled = false;
    scene.add(backdropMesh);

    // 2) Core High-Res D/G Glyph Atlas (disable mipmaps on light/integrated/mobile tiers for 2x faster bilinear sampling)
    const atlas = createDGAtlasTexture(isLightTier);

    // 3) Uninterrupted Multi-Layer Continuous Snowfall & Deep Starfield
    const snowfall = createSnowfall(quality.snowCount, quality.starCount, atlas.texture);
    snowfall.setPixelRatio(renderer.getPixelRatio());
    snowfall.setReducedMotion(reducedMotion);
    scene.add(snowfall.starsMesh, snowfall.farSnowMesh, snowfall.snowMesh);

    // 4) Core GPU Particle Engine + All Chained Formations
    const mainEngine = createDGParticles({
      count: quality.mainParticleCount,
      atlasTexture: atlas.texture,
      sizeScale: quality.sizeScale,
      glowIntensity: quality.isMobile ? 1.0 : 1.1,
      fogColor: DG_COLORS.deepGreen,
    });
    mainEngine.setReducedMotion(reducedMotion);
    scene.add(mainEngine.mesh);

    const opening = buildOpeningFormations(quality.mainParticleCount);
    const tree = buildChristmasTreeFormation(quality.mainParticleCount);
    const greeting = buildFinalGreetingFormation(quality.mainParticleCount);

    mainEngine.registerFormation('opening_scatter', opening.scatter);
    mainEngine.registerFormation('opening_genesis', opening.genesis);
    mainEngine.registerFormation('tree', tree);
    mainEngine.registerFormation('greeting', greeting);

    // 5) Dedicated Articulated Rigged Actors & Finale Image Reconstruction
    const reindeerScene = createReindeerScene(atlas.texture, isLightTier);
    const santaScene = createSantaScene(atlas.texture, isLightTier);
    const giftScene = createGiftScene(atlas.texture);
    const finaleCols = isLightTier
      ? quality.tier === 'low' ? 54 : 68
      : 120;
    const finaleScene = createFinaleImageScene(atlas.texture, finaleCols);
    setFinaleImageRef.current = (url: string) => finaleScene.setImage(url);
    if (finaleImageUrl) finaleScene.setImage(finaleImageUrl);
    scene.add(reindeerScene.group, santaScene.group, giftScene.group, finaleScene.group);

    // 7) Extruded 3D Chrome-Silver D/G Accents, Star Rays, Light Streaks & Frozen Lake Glow
    const heroObjects = createHeroDGObjects(quality.enableExtrudedHero);
    scene.add(heroObjects.group);

    // Smoothly damped continuous state variables (eliminates every possible snap/jump)
    const smooth = {
      mainAlpha: 0.85,
      floorAlpha: 0.16,
      starAlpha: 0,
      streakAlpha: 0.34,
      ornamentAlpha: 0.32,
      monogramAlpha: 0,
      reindeerVis: 0,
      santaVis: 0,
      camX: 0,
      camY: 0.25,
      camZ: EXPERIENCE_CONFIG.baseCameraZ + 1.2,
      lookY: 0.05,
      rotY: 0,
      warmth: 0.25,
      aurora: 1.05,
      transEnergy: 0,
      flowX: 0,
      flowY: 0,
      waveAmp: 0,
      fog: 0,
      auroraPulse: 0,
      frostBloom: 0,
      finaleOpacity: 0,
    };
    const accentCurrent = new THREE.Color(DG_COLORS.borealisTeal);
    const accentTarget = new THREE.Color(DG_COLORS.borealisTeal);
    const BOREALIS_COLOR = new THREE.Color(DG_COLORS.borealisTeal);
    const ZERO_VEC = new THREE.Vector3(0, 0, 0);

    // Organic state-driven story director
    const story = {
      beatIndex: 0,
      beatElapsed: 0,
      lastChapter: '' as StoryChapterId | '',
      lastUiKey: '',
      treeSpinOffset: 0,
      reindeerProgress: 0,
      santaProgress: 0,
    };

    const emitUI = (
      chapter: StoryChapterId,
      showTagline: boolean,
      showGreeting: boolean,
      showFinaleCaption: boolean
    ) => {
      const key = `${chapter}-${showTagline ? 1 : 0}-${showGreeting ? 1 : 0}-${showFinaleCaption ? 1 : 0}`;
      if (key !== story.lastUiKey) {
        story.lastUiKey = key;
        onStoryStateRef.current({ chapter, showTagline, showGreeting, showFinaleCaption });
      }
    };

    const enterBeat = (index: number) => {
      const beat = STORY_FLOW[index];
      story.beatIndex = index;
      story.beatElapsed = 0;

      if (beat.id === 'santa_flight') {
        giftScene.resetEvents();
        story.santaProgress = 0;
      } else if (beat.id === 'tree_release') {
        // Start reindeer right at the beginning of Chapter III (zero dead waiting!)
        story.reindeerProgress = 0;
      } else if (index === 0) {
        storyClock.elapsed = 0;
      }

      if (beat.chapter !== story.lastChapter) {
        story.lastChapter = beat.chapter;
        audioManager.onChapterEnter(beat.chapter);
      }
    };

    triggerStartRef.current = () => {
      story.lastChapter = '';
      enterBeat(0);
    };

    // Cache viewport dimensions (eliminates per-frame DOM layout reflow checks!)
    let viewW = initW;
    let viewH = initH;
    let aspect = Math.max(0.45, viewW / Math.max(1, viewH));
    let baseZ = aspect < 0.78 ? 22.8 : aspect < 1.1 ? 19.6 : EXPERIENCE_CONFIG.baseCameraZ;

    // Pointer parallax smoothing
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / Math.max(1, viewW)) * 2 - 1;
      pointerTarget.y = -((e.clientY / Math.max(1, viewH)) * 2 - 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      viewW = Math.max(1, container.clientWidth || window.innerWidth);
      viewH = Math.max(1, container.clientHeight || window.innerHeight);
      aspect = Math.max(0.45, viewW / viewH);
      baseZ = aspect < 0.78 ? 22.8 : aspect < 1.1 ? 19.6 : EXPERIENCE_CONFIG.baseCameraZ;
      camera.aspect = viewW / viewH;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
      snowfall.setPixelRatio(renderer.getPixelRatio());
    };
    window.addEventListener('resize', handleResize);

    // Master RAF loop with single-instance guard, viewport/tab pause, & adaptive DPR governor
    let rafId = 0;
    let isDisposed = false;
    let isInViewport = true;
    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let isLoopRunning = false;
    let elapsed = 0;
    let prevPerf = performance.now();
    let greetingProgressOut = 0;
    let smoothFpsDt = 1 / 60;
    let activeDpr = quality.maxDpr;
    const minDpr = isLightTier ? 0.65 : 0.85;
    let dprCheckTimer = 0;
    let snowWindSpeed = 0.28;
    let snowWindOffset = 0;
    let snowOpacitySmooth = 0.8;
    let starsOpacitySmooth = 0.88;

    const renderLoop = (nowPerf: number) => {
      if (isDisposed || !isInViewport || !isTabVisible) {
        isLoopRunning = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(renderLoop);
      const rawDt = (nowPerf - prevPerf) * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      prevPerf = nowPerf;
      elapsed += dt;

      // Adaptive DPR step-down whenever a device drops below ~45 FPS (works even when starting at DPR 1.0!)
      if (activeDpr > minDpr && rawDt < 0.25) {
        smoothFpsDt += (rawDt - smoothFpsDt) * 0.1;
        dprCheckTimer += dt;
        if (dprCheckTimer > 1.2 && smoothFpsDt > 0.022) {
          dprCheckTimer = 0;
          smoothFpsDt = 1 / 60;
          activeDpr = Math.max(minDpr, +(activeDpr - 0.12).toFixed(2));
          renderer.setPixelRatio(activeDpr);
          snowfall.setPixelRatio(activeDpr);
        }
      }

      // Critically-damped pointer parallax
      pointerSmooth.x = damp(pointerSmooth.x, pointerTarget.x, 4.0, dt);
      pointerSmooth.y = damp(pointerSmooth.y, pointerTarget.y, 4.0, dt);

      mainEngine.setTime(elapsed);
      mainEngine.setParallax(pointerSmooth.x, pointerSmooth.y);
      reindeerScene.setParallax(pointerSmooth.x, pointerSmooth.y);
      santaScene.setParallax(pointerSmooth.x, pointerSmooth.y);
      giftScene.setParallax(pointerSmooth.x, pointerSmooth.y);
      finaleScene.setParallax(pointerSmooth.x, pointerSmooth.y);
      snowfall.setParallax(pointerSmooth.x, pointerSmooth.y);

      // Live real-time FFT audio features from the user's uploaded Christmas track
      const audio = audioManager.sample(dt);
      const beatPulse = reducedMotion ? audio.beatPulse * 0.3 : audio.beatPulse;

      backdropMat.uniforms.uTime.value = elapsed;
      backdropMat.uniforms.uCenter.value.set(
        0.5 + pointerSmooth.x * 0.04,
        0.5 + pointerSmooth.y * 0.04
      );
      backdropMat.uniforms.uBeatPulse.value = beatPulse;
      backdropMat.uniforms.uAudioEnergy.value = audio.energy;

      // Continuous winter snowfall using smoothly INTEGRATED wind offset
      // (eliminates horizontal teleporting/jittering when music beats change)
      const targetWindSpeed = 0.28 + Math.sin(elapsed * 0.14) * 0.14 + audio.energy * 0.18;
      snowWindSpeed = damp(snowWindSpeed, targetWindSpeed, 1.8, dt);
      snowWindOffset += dt * snowWindSpeed;
      if (snowWindOffset > 20800) snowWindOffset -= 20800; // exact common multiple of 40 and 52 (zero seam!)

      const targetSnowOpacity = enteredRef.current ? 0.86 + audio.energy * 0.08 : 0.8;
      const targetStarsOpacity = 0.86 + beatPulse * 0.1;
      snowOpacitySmooth = damp(snowOpacitySmooth, targetSnowOpacity, 3.0, dt);
      starsOpacitySmooth = damp(starsOpacitySmooth, targetStarsOpacity, 4.5, dt);

      snowfall.update(
        elapsed,
        snowOpacitySmooth,
        snowWindOffset,
        starsOpacitySmooth
      );

      // Target visual parameters (smoothly damped every frame)
      let tMainAlpha = 0.86;
      let tFloorAlpha = 0.16;
      let tStarAlpha = 0;
      let tStreakAlpha = 0.34;
      let tOrnamentAlpha = 0.32;
      let tMonogramAlpha = 0;
      let tReindeerVis = 0;
      let tSantaVis = 0;
      let tCamX = pointerSmooth.x * 0.35;
      let tCamY = 0.2 + pointerSmooth.y * 0.15;
      let tCamZ = baseZ + 0.8;
      let tLookY = 0.05;
      let tRotY = Math.sin(elapsed * 0.16) * 0.16;
      let tWarmth = 0.25;
      let tAurora = 1.05;
      let tTransEnergy = 0;
      let tFlowX = 0;
      let tFlowY = 0;
      let tWaveAmp = 0;
      let tFog = 0;
      let tAuroraPulse = 0;
      let tFrostBloom = 0;
      let tFinaleOpacity = 0;
      let fPhotoOpacity = 0;
      let fPhotoDissolve = 0;
      let fBreak = 0;
      let fGlyphMix = 0;
      let fAssemble = 0;
      let fFinishGlow = 0;
      let fSheen = -0.4;
      let fBeatProgress = 0;
      let fIsDissolving = false;

      if (!enteredRef.current) {
        // Serene living winter curtain calmly floating in opening_scatter (zero jitter, zero snap on Enter)
        mainEngine.setMorphPair('opening_scatter', 'opening_genesis', 0.0, 0.3, 0.0);
        mainEngine.setExplodeImmediate(ZERO_VEC, 0);
        accentTarget.set(DG_COLORS.borealisTeal);
      } else {
        const beat = STORY_FLOW[story.beatIndex];
        story.beatElapsed += dt;
        const speedFactor = reducedMotion ? 0.82 : 1.0;
        const totalBeatSpan = (beat.morphSpan + beat.holdSpan) / speedFactor;
        storyClock.total = storyTotalSum / speedFactor;
        storyClock.elapsed = Math.min(
          storyClock.total,
          STORY_BEAT_OFFSETS[story.beatIndex] / speedFactor +
            Math.min(totalBeatSpan, story.beatElapsed)
        );
        const morphDuration = beat.morphSpan / speedFactor;
        const rawMorph =
          morphDuration <= 0.05
            ? 1
            : Math.min(1, story.beatElapsed / Math.max(0.05, morphDuration));
        const easedMorph = smootherstep(easeSine(rawMorph));
        const beatProgress = Math.min(1, story.beatElapsed / Math.max(0.05, totalBeatSpan));

        // Drive strictly chained particle morph (no snaps at endpoints!)
        mainEngine.setMorphPair(
          beat.morphFrom,
          beat.morphTo,
          easedMorph,
          beat.spread,
          beat.swirlAmp
        );
        mainEngine.setExplodeImmediate(ZERO_VEC, 0);

        audioManager.tickAmbient(elapsed, beat.chapter);

        let showTagline = false;
        let showGreeting = false;
        let showFinaleCaption = false;

        const morphBell = morphDuration <= 0.05 ? 0 : Math.sin(easedMorph * Math.PI);

        switch (beat.id) {
          case 'opening_awaken':
            tMainAlpha = 0.86 + easedMorph * 0.1;
            tStreakAlpha = 0.06 + easedMorph * 0.18;
            tOrnamentAlpha = 0.16;
            tFloorAlpha = easedMorph * 0.18;
            tCamZ = baseZ + 1.6 - easedMorph * 1.45;
            tWarmth = 0.2 + easedMorph * 0.28;
            tAurora = 1.0 + easedMorph * 0.22;
            tRotY = Math.sin(elapsed * 0.2) * 0.08;
            tTransEnergy = morphBell * 0.42;
            tFlowX = 0;
            tFlowY = 0.15;
            tAuroraPulse = morphBell * 0.48;
            tFrostBloom = morphBell * 0.35;
            accentTarget.set(DG_COLORS.borealisTeal);
            showTagline = beatProgress > 0.18 && beatProgress < 0.9;
            break;

          case 'opening_to_tree':
            tMainAlpha = 0.98;
            tStreakAlpha = (1 - easedMorph) * 0.42 + morphBell * 0.25;
            tOrnamentAlpha = 0.32;
            tFloorAlpha = 0.22 + easedMorph * 0.68;
            tStarAlpha = smootherstep((easedMorph - 0.55) / 0.45);
            tCamZ = baseZ - easedMorph * 0.35;
            tCamY = 0.2 + easedMorph * 0.12;
            tWarmth = 0.45 + tStarAlpha * 0.25;
            tAurora = 1.15;
            tTransEnergy = morphBell * 0.72;
            tFlowX = 0;
            tFlowY = 0.95; // frost rises organically from DG crest into the pine tree
            tFog = morphBell * 0.52;
            tAuroraPulse = morphBell * 0.68;
            tFrostBloom = morphBell * 0.58;
            story.treeSpinOffset += dt * (reducedMotion ? 0.08 : 0.28);
            tRotY = Math.sin(story.treeSpinOffset * 0.7) * 0.25 + story.treeSpinOffset * 0.12;
            accentTarget.set(DG_COLORS.iceBlue);
            break;

          case 'tree_showcase':
            tMainAlpha = 1.0;
            tStreakAlpha = 0.08;
            tOrnamentAlpha = 0.34;
            tFloorAlpha = 0.92;
            tStarAlpha = 1.0;
            tCamZ = baseZ - 0.45 - Math.sin(beatProgress * Math.PI) * 0.75;
            tCamY = 0.32 + Math.sin(beatProgress * Math.PI) * 0.15;
            tWarmth = 0.72;
            tAurora = 1.18;
            story.treeSpinOffset += dt * (reducedMotion ? 0.08 : 0.34);
            tRotY = Math.sin(story.treeSpinOffset * 0.7) * 0.25 + story.treeSpinOffset * 0.12;
            accentTarget.set(DG_COLORS.iceBlue);
            break;

          case 'tree_release':
            // Reindeer enters smoothly right as the pine tree dissolves (no wait/blank delay!)
            story.reindeerProgress = easedMorph * 0.18;
            tMainAlpha = 0.96 - easedMorph * 0.72;
            tStreakAlpha = morphBell * 0.48;
            tOrnamentAlpha = 0.2;
            tFloorAlpha = 0.92 * (1 - easedMorph) + 0.14;
            tStarAlpha = 1 - smootherstep(easedMorph * 1.6);
            tReindeerVis = smootherstep(easedMorph * 1.35);
            tCamZ = baseZ + 0.25 + easedMorph * 0.15;
            tWarmth = 0.55;
            tAurora = 1.18;
            tTransEnergy = morphBell * 0.82;
            tFlowX = 1.05;
            tFlowY = 0.18; // rightward winter wind carries dissolving pine into the reindeer
            tFog = morphBell * 0.55;
            tAuroraPulse = morphBell * 0.68;
            tFrostBloom = morphBell * 0.48;
            tRotY = Math.sin(elapsed * 0.22) * 0.12;
            accentTarget.set(DG_COLORS.glacierCyan);
            break;

          case 'reindeer_glide': {
            // Seamlessly continue from tree_release (0.18 -> 1.0) with no dip back to invisible
            story.reindeerProgress = 0.18 + beatProgress * 0.82;
            const exitBlend = smootherstep((beatProgress - 0.76) / 0.24);
            tMainAlpha = exitBlend * 0.14;
            tFloorAlpha = 0.16;
            tOrnamentAlpha = 0.14;
            tStreakAlpha = 0.18 + exitBlend * 0.24;
            tReindeerVis = 1 - smootherstep(Math.max(0, (beatProgress - 0.82) / 0.18));
            tSantaVis = smootherstep((beatProgress - 0.84) / 0.16) * 0.45;
            tCamX = -0.35 + story.reindeerProgress * 0.7 + pointerSmooth.x * 0.25;
            tCamZ = baseZ + 0.45;
            tCamY = 0.22;
            tWarmth = 0.56;
            tAurora = 1.22;
            tTransEnergy = exitBlend * 0.78;
            tFlowX = 0.88;
            tFlowY = 0.55; // ascending diagonal stardust sweeps from leaping stag into Santa's sleigh
            tFog = exitBlend * 0.55;
            tAuroraPulse = exitBlend * 0.72;
            tFrostBloom = exitBlend * 0.45;
            tRotY = Math.sin(elapsed * 0.15) * 0.08;
            accentTarget.set(DG_COLORS.glacierCyan);
            break;
          }

          case 'santa_flight': {
            story.santaProgress = beatProgress;
            const blastT = beatProgress > 0.74 ? (beatProgress - 0.74) / 0.26 : 0;
            const blastFlash = blastT > 0 ? Math.sin(blastT * Math.PI) : 0;
            tMainAlpha = 0;
            tFloorAlpha = 0.08 + blastFlash * 0.28;
            tOrnamentAlpha = 0.12;
            tStreakAlpha = 0.16 + blastFlash * 0.42;
            tSantaVis = smootherstep(Math.min(1, beatProgress * 6.0));
            tCamX = pointerSmooth.x * 0.28;
            tCamZ = baseZ + 0.65 - Math.sin(Math.min(1, beatProgress / 0.74) * Math.PI) * 0.5 + blastT * 0.45;
            tCamY = 0.4;
            tLookY = 0.4;
            tWarmth = 0.52 + blastFlash * 0.45;
            tAurora = 1.15 + blastFlash * 0.5;
            tFog = blastFlash * 0.4;
            tAuroraPulse = blastFlash * 1.0;
            tFrostBloom = blastFlash * 0.85;
            tRotY = 0;
            accentTarget.set(blastT > 0 ? DG_COLORS.snow : DG_COLORS.auroraViolet);
            break;
          }

          case 'greeting_form':
            tMainAlpha = 0.96;
            tFloorAlpha = 0.1 + easedMorph * 0.36;
            tOrnamentAlpha = 0.28;
            tMonogramAlpha = quality.enableExtrudedHero
              ? smootherstep((easedMorph - 0.5) / 0.5) * 0.95
              : 0;
            tStreakAlpha = (1 - easedMorph) * 0.42;
            tCamZ = baseZ + 0.25;
            tCamY = 0.1;
            tWarmth = 0.76;
            tAurora = 1.08;
            tTransEnergy = morphBell * 0.68;
            tFlowX = 0;
            tFlowY = 0.32; // serene upward lift forming the frosted wreath crest
            tWaveAmp = morphBell * 0.26;
            tFog = morphBell * 0.48;
            tAuroraPulse = morphBell * 0.6;
            tFrostBloom = morphBell * 0.52;
            tRotY = Math.sin(elapsed * 0.24) * 0.075;
            accentTarget.set(DG_COLORS.snow);
            showGreeting = easedMorph > 0.72;
            break;

          case 'greeting_to_finale':
            tMainAlpha = 0.96 - easedMorph * 0.72;
            tFloorAlpha = 0.46 * (1 - easedMorph);
            tOrnamentAlpha = 0.22 * (1 - easedMorph * 0.5);
            tMonogramAlpha = quality.enableExtrudedHero
              ? 0.95 * (1 - smootherstep(easedMorph * 1.45))
              : 0;
            tStreakAlpha = morphBell * 0.34;
            tCamZ = baseZ + 0.25 + easedMorph * 0.85;
            tCamY = 0.1 + easedMorph * 0.25;
            tWarmth = 0.76 - easedMorph * 0.28;
            tAurora = 1.08;
            tTransEnergy = morphBell * 0.76;
            tFlowX = 0.1;
            tFlowY = 0.25;
            tFog = morphBell * 0.58;
            tAuroraPulse = morphBell * 0.68;
            tFrostBloom = morphBell * 0.52;
            tRotY = Math.sin(elapsed * 0.2) * 0.06;
            tFinaleOpacity = smootherstep((easedMorph - 0.6) / 0.4) * 0.65;
            fPhotoOpacity = 1.0;
            fPhotoDissolve = 0.0;
            accentTarget.set(DG_COLORS.snow);
            showGreeting = false;
            break;

          case 'finale_image': {
            // Natural 8-step finale: Original Photo -> Break -> D/G Characters -> Swirl -> Assemble -> Complete
            const p = beatProgress;
            tMainAlpha = 0;
            tFloorAlpha = 0.14;
            tOrnamentAlpha = 0.08;
            tStreakAlpha = Math.sin(Math.max(0, Math.min(1, (p - 0.3) / 0.4)) * Math.PI) * 0.24;
            // Fit full 15.2-unit DG Team photograph cleanly inside narrow/portrait viewports too
            const halfFovTan = Math.tan((EXPERIENCE_CONFIG.cameraFov * Math.PI) / 360);
            const fitZ = Math.max(baseZ + 1.0, 8.2 / Math.max(0.25, halfFovTan * aspect));
            tCamZ =
              fitZ -
              smootherstep(p / 0.25) * 0.35 -
              smootherstep((p - 0.62) / 0.25) * 0.55;
            tCamY = 0.34;
            tLookY = 0.34;
            tWarmth = 0.48;
            tAurora = 1.08;
            tAuroraPulse = Math.sin(Math.max(0, Math.min(1, (p - 0.28) / 0.42)) * Math.PI) * 0.58;
            tFrostBloom = 0.22 + smootherstep((p - 0.66) / 0.22) * 0.28;
            tFinaleOpacity = 1.0;
            accentTarget.set(DG_COLORS.iceBlue);

            // Pass normalized progress straight into FinaleImageScene (drives HTML Canvas DG Team sequence)
            fBeatProgress = p;
            // Phase 1 (0.00 - 0.13): Original photo displayed crisply (custom uploaded photos only)
            // Phase 2 (0.13 - 0.28): Dissolve photo into tiny glowing pixel sparks
            fPhotoDissolve = smootherstep((p - 0.13) / 0.16);
            fPhotoOpacity = 1.0 - smootherstep((p - 0.22) / 0.09);
            // Phase 3 (0.16 - 0.35): Pixel sparks transform into individual D & G characters
            fGlyphMix = smootherstep((p - 0.16) / 0.16);
            // Phase 4 (0.14 - 0.42): Flowing, swirling, flying outward across open sky
            fBreak = smootherstep((p - 0.14) / 0.26);
            // Phase 5 (0.40 - 0.68): Brightness & structure staggered arrival into exact D/G mosaic
            fAssemble = smootherstep((p - 0.4) / 0.28);
            // Phase 6 (0.64 - 1.00): Luminous relief finish + diagonal moonlight sheen sweep
            fFinishGlow = smootherstep((p - 0.64) / 0.16);
            const sheenT = Math.max(0, Math.min(1, (p - 0.7) / 0.24));
            fSheen = -0.35 + sheenT * 1.75;
            showFinaleCaption = p > 0.7;
            break;
          }

          case 'finale_dissolve':
            fIsDissolving = true;
            fBeatProgress = 1.0;
            greetingProgressOut = easedMorph;
            tMainAlpha = 0.16 + easedMorph * 0.7;
            tFloorAlpha = 0.14 * (1 - easedMorph);
            tOrnamentAlpha = 0.08 + easedMorph * 0.18;
            tStreakAlpha = morphBell * 0.28;
            tCamZ = baseZ + 0.6 + easedMorph * 1.4;
            tCamY = 0.32 - easedMorph * 0.08;
            tLookY = 0.32 - easedMorph * 0.27;
            tWarmth = 0.45 - easedMorph * 0.25;
            tAurora = 1.05 - easedMorph * 0.05;
            tTransEnergy = morphBell * 0.72;
            tFlowX = 0.2;
            tFlowY = 0.36;
            tFog = morphBell * 0.56;
            tAuroraPulse = morphBell * 0.64;
            tFrostBloom = morphBell * 0.46;
            tFinaleOpacity = 1 - easedMorph;
            fPhotoOpacity = 0;
            fPhotoDissolve = 1;
            fBreak = 1;
            fGlyphMix = 1;
            fAssemble = 1 - easedMorph * 0.65;
            fFinishGlow = 1 - easedMorph;
            accentTarget
              .set(DG_COLORS.iceBlue)
              .lerp(BOREALIS_COLOR, greetingProgressOut);
            showFinaleCaption = false;
            break;
        }

        emitUI(beat.chapter, showTagline, showGreeting, showFinaleCaption);

        // Beat-snapped progression; after santa_flight's blast completes, restart the loop immediately!
        const overtime = story.beatElapsed - totalBeatSpan;
        if (
          overtime >= 0 &&
          (beat.id === 'tree_release' ||
            beat.id === 'santa_flight' ||
            !audio.isPlaying ||
            audio.isBeatFrame ||
            overtime >= 0.35)
        ) {
          const nextIdx = (story.beatIndex + 1) % STORY_FLOW.length;
          enterBeat(nextIdx);
        }
      }

      // Critically-damped interpolation tuned to match brisk 2x chapter pacing
      smooth.mainAlpha = damp(smooth.mainAlpha, tMainAlpha, 4.4, dt);
      smooth.floorAlpha = damp(smooth.floorAlpha, tFloorAlpha, 3.6, dt);
      smooth.starAlpha = damp(smooth.starAlpha, tStarAlpha, 4.0, dt);
      smooth.streakAlpha = damp(smooth.streakAlpha, tStreakAlpha, 3.6, dt);
      smooth.ornamentAlpha = damp(smooth.ornamentAlpha, tOrnamentAlpha, 3.4, dt);
      smooth.monogramAlpha = damp(smooth.monogramAlpha, tMonogramAlpha, 4.0, dt);
      smooth.reindeerVis = damp(smooth.reindeerVis, tReindeerVis, 4.8, dt);
      smooth.santaVis = damp(smooth.santaVis, tSantaVis, 4.8, dt);
      smooth.camX = damp(smooth.camX, tCamX, 2.5, dt);
      smooth.camY = damp(smooth.camY, tCamY, 2.5, dt);
      smooth.camZ = damp(smooth.camZ, tCamZ, 2.4, dt);
      smooth.lookY = damp(smooth.lookY, tLookY, 2.5, dt);
      smooth.rotY = damp(smooth.rotY, tRotY, 3.4, dt);
      smooth.warmth = damp(smooth.warmth, tWarmth, 2.8, dt);
      smooth.aurora = damp(smooth.aurora, tAurora, 2.8, dt);
      smooth.transEnergy = damp(smooth.transEnergy, tTransEnergy, 4.0, dt);
      smooth.flowX = damp(smooth.flowX, tFlowX, 3.2, dt);
      smooth.flowY = damp(smooth.flowY, tFlowY, 3.2, dt);
      smooth.waveAmp = damp(smooth.waveAmp, tWaveAmp, 3.6, dt);
      smooth.fog = damp(smooth.fog, tFog, 3.0, dt);
      smooth.auroraPulse = damp(smooth.auroraPulse, tAuroraPulse, 3.2, dt);
      smooth.frostBloom = damp(smooth.frostBloom, tFrostBloom, 3.4, dt);
      smooth.finaleOpacity = damp(smooth.finaleOpacity, tFinaleOpacity, 4.4, dt);
      accentCurrent.lerp(accentTarget, 1 - Math.exp(-1.6 * dt));

      mainEngine.setGlobalAlpha(smooth.mainAlpha);
      mainEngine.setTransitionEffect(
        smooth.transEnergy,
        smooth.flowX,
        smooth.flowY,
        smooth.waveAmp + audio.bass * 0.1
      );
      mainEngine.setAudioBeat(beatPulse, audio.high);
      mainEngine.mesh.rotation.y = reducedMotion ? smooth.rotY * 0.25 : smooth.rotY;

      reindeerScene.update(elapsed, story.reindeerProgress, smooth.reindeerVis, reducedMotion, beatPulse, audio.high);
      santaScene.update(elapsed, story.santaProgress, smooth.santaVis, reducedMotion, beatPulse, audio.high);
      giftScene.update(
        elapsed,
        story.santaProgress,
        smooth.santaVis * (story.santaProgress < 0.72 ? 1 : 0),
        reducedMotion,
        () => audioManager.playGiftOpenSfx(),
        beatPulse,
        audio.high
      );
      finaleScene.update({
        globalTime: elapsed,
        opacity: smooth.finaleOpacity,
        photoOpacity: fPhotoOpacity,
        photoDissolve: fPhotoDissolve,
        breakProgress: fBreak,
        glyphMix: fGlyphMix,
        assembleProgress: fAssemble,
        finishGlow: fFinishGlow + beatPulse * 0.16 * (fFinishGlow > 0.5 ? 1 : 0),
        sheen: fSheen,
        reducedMotion,
        beatProgress: fBeatProgress,
        isDissolving: fIsDissolving,
      });

      heroObjects.update(elapsed, {
        ornamentAlpha: smooth.ornamentAlpha * (1 + beatPulse * 0.28),
        starAlpha: smooth.starAlpha * (1 + beatPulse * 0.35),
        floorAlpha: smooth.floorAlpha * (1 + audio.bass * 0.25),
        monogramAlpha: smooth.monogramAlpha,
        streakAlpha: smooth.streakAlpha * (1 + audio.mid * 0.35),
      });

      backdropMat.uniforms.uWarmth.value = smooth.warmth;
      backdropMat.uniforms.uAuroraIntensity.value = smooth.aurora;
      backdropMat.uniforms.uTransitionFog.value = smooth.fog;
      backdropMat.uniforms.uAuroraPulse.value = smooth.auroraPulse;
      backdropMat.uniforms.uFrostBloom.value = smooth.frostBloom;
      backdropMat.uniforms.uAccent.value.copy(accentCurrent);

      camera.position.set(smooth.camX, smooth.camY, smooth.camZ);
      camera.lookAt(0, smooth.lookY, 0);

      renderer.render(scene, camera);
    };
    const syncLoopState = () => {
      const shouldRun = !isDisposed && isInViewport && isTabVisible;
      if (shouldRun && !isLoopRunning) {
        if (rafId) cancelAnimationFrame(rafId);
        isLoopRunning = true;
        prevPerf = performance.now();
        rafId = requestAnimationFrame(renderLoop);
      } else if (!shouldRun && isLoopRunning) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        isLoopRunning = false;
      }
    };

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncLoopState();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isInViewport = entries.some((entry) => entry.isIntersecting);
          syncLoopState();
        },
        { threshold: 0.01 }
      );
      observer.observe(container);
    }

    syncLoopState();

    // If already entered on mount, begin immediately at beat 0
    if (enteredRef.current) {
      enterBeat(0);
    }

    return () => {
      isDisposed = true;
      isLoopRunning = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      triggerStartRef.current = null;

      mainEngine.dispose();
      snowfall.dispose();
      reindeerScene.dispose();
      santaScene.dispose();
      giftScene.dispose();
      finaleScene.dispose();
      setFinaleImageRef.current = null;
      heroObjects.dispose();
      backdropGeo.dispose();
      backdropMat.dispose();
      atlas.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full overflow-hidden bg-[#071422]"
    />
  );
}
