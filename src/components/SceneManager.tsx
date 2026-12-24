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
import { createParticleWave } from '@/engine/WaveEngine';
import { createSnowfall } from '@/engine/SnowfallSystem';
import { createHeroDGObjects } from '@/engine/HeroDGObjects';
import { buildOpeningFormations } from '@/scenes/OpeningScene';
import { buildChristmasTreeFormation } from '@/scenes/ChristmasTreeScene';
import { createReindeerScene } from '@/scenes/ReindeerScene';
import { createSantaScene } from '@/scenes/SantaScene';
import { createGiftScene } from '@/scenes/GiftScene';
import { buildMagicWaveFormations } from '@/scenes/MagicWaveScene';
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
  | 'wave_bell'
  | 'wave_snowflake'
  | 'wave_candycane'
  | 'wave_ornament'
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
    id: 'opening_awaken',
    chapter: 'opening',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_genesis',
    morphSpan: 5.2,
    holdSpan: 2.8,
    swirlAmp: 0.72,
    spread: 0.3,
  },
  {
    id: 'opening_to_tree',
    chapter: 'tree',
    morphFrom: 'opening_genesis',
    morphTo: 'tree',
    morphSpan: 3.8,
    holdSpan: 0.4,
    swirlAmp: 2.4,
    spread: 0.36,
  },
  {
    id: 'tree_showcase',
    chapter: 'tree',
    morphFrom: 'tree',
    morphTo: 'tree',
    morphSpan: 0.01,
    holdSpan: 4.6,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'tree_release',
    chapter: 'reindeer',
    morphFrom: 'tree',
    morphTo: 'opening_scatter',
    morphSpan: 2.8,
    holdSpan: 0.2,
    swirlAmp: 2.2,
    spread: 0.38,
  },
  {
    id: 'reindeer_glide',
    chapter: 'reindeer',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 0.01,
    holdSpan: 7.4,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'santa_flight',
    chapter: 'santa',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 0.01,
    holdSpan: 8.6,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'wave_bell',
    chapter: 'waves',
    morphFrom: 'opening_scatter',
    morphTo: 'wave_bell',
    morphSpan: 3.1,
    holdSpan: 2.4,
    swirlAmp: 1.85,
    spread: 0.34,
  },
  {
    id: 'wave_snowflake',
    chapter: 'waves',
    morphFrom: 'wave_bell',
    morphTo: 'wave_snowflake',
    morphSpan: 2.9,
    holdSpan: 2.4,
    swirlAmp: 2.0,
    spread: 0.36,
  },
  {
    id: 'wave_candycane',
    chapter: 'waves',
    morphFrom: 'wave_snowflake',
    morphTo: 'wave_candycane',
    morphSpan: 2.8,
    holdSpan: 2.3,
    swirlAmp: 1.9,
    spread: 0.34,
  },
  {
    id: 'wave_ornament',
    chapter: 'waves',
    morphFrom: 'wave_candycane',
    morphTo: 'wave_ornament',
    morphSpan: 2.8,
    holdSpan: 2.4,
    swirlAmp: 1.95,
    spread: 0.34,
  },
  {
    id: 'greeting_form',
    chapter: 'greeting',
    morphFrom: 'wave_ornament',
    morphTo: 'greeting',
    morphSpan: 3.6,
    holdSpan: 5.4,
    swirlAmp: 2.1,
    spread: 0.38,
  },
  {
    id: 'greeting_to_finale',
    chapter: 'greeting',
    morphFrom: 'greeting',
    morphTo: 'opening_scatter',
    morphSpan: 3.0,
    holdSpan: 0.1,
    swirlAmp: 1.8,
    spread: 0.38,
  },
  {
    id: 'finale_image',
    chapter: 'greeting',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 15.0,
    holdSpan: 9.0,
    swirlAmp: 0,
    spread: 0,
  },
  {
    id: 'finale_dissolve',
    chapter: 'greeting',
    morphFrom: 'opening_scatter',
    morphTo: 'opening_scatter',
    morphSpan: 3.4,
    holdSpan: 0.2,
    swirlAmp: 0,
    spread: 0,
  },
] as const;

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
    const quality = detectQualityProfile(reducedMotion);
    const easeSine = gsap.parseEase('sine.inOut');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !quality.isMobile && quality.tier !== 'low',
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onContextLostRef.current?.();
      return;
    }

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

    // 2) Core High-Res D/G Glyph Atlas (R: sharp core, G: frost halo, B: wide bloom)
    const atlas = createDGAtlasTexture();
    if (quality.isMobile) {
      atlas.texture.generateMipmaps = false;
      atlas.texture.minFilter = THREE.LinearFilter;
      atlas.texture.needsUpdate = true;
    }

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
    const wavesHero = buildMagicWaveFormations(quality.mainParticleCount);
    const greeting = buildFinalGreetingFormation(quality.mainParticleCount);

    mainEngine.registerFormation('opening_scatter', opening.scatter);
    mainEngine.registerFormation('opening_genesis', opening.genesis);
    mainEngine.registerFormation('tree', tree);
    mainEngine.registerFormation('wave_bell', wavesHero.bell);
    mainEngine.registerFormation('wave_snowflake', wavesHero.snowflake);
    mainEngine.registerFormation('wave_candycane', wavesHero.candyCane);
    mainEngine.registerFormation('wave_ornament', wavesHero.ornament);
    mainEngine.registerFormation('greeting', greeting);

    // 5) Dedicated Frozen Aurora Wave Ocean Engine
    const waveEngine = createParticleWave({
      count: quality.waveParticleCount,
      atlasTexture: atlas.texture,
      width: 38,
      depth: 26,
      yOffset: -2.45,
    });
    waveEngine.setReducedMotion(reducedMotion);
    scene.add(waveEngine.mesh);

    // 6) Dedicated Articulated Rigged Actors & Finale Image Reconstruction
    const reindeerScene = createReindeerScene(atlas.texture, quality.isMobile);
    const santaScene = createSantaScene(atlas.texture, quality.isMobile);
    const giftScene = createGiftScene(atlas.texture);
    const finaleCols = quality.isMobile
      ? quality.tier === 'low' ? 58 : 74
      : quality.tier === 'high' ? 152 : 110;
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
      waveOpacity: 0,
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
      } else if (beat.id === 'reindeer_glide') {
        story.reindeerProgress = 0;
      }

      if (beat.chapter !== story.lastChapter) {
        story.lastChapter = beat.chapter;
        audioManager.onChapterEnter(beat.chapter);
      } else if (
        beat.id === 'wave_snowflake' ||
        beat.id === 'wave_candycane' ||
        beat.id === 'wave_ornament'
      ) {
        audioManager.playSculptureMorphChime();
      }
    };

    triggerStartRef.current = () => {
      story.lastChapter = '';
      enterBeat(0);
    };

    // Pointer parallax smoothing
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerTarget.y = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      snowfall.setPixelRatio(renderer.getPixelRatio());
    };
    window.addEventListener('resize', handleResize);

    // Master RAF loop with clamped delta-time & adaptive mobile DPR governor
    let rafId = 0;
    const startPerf = performance.now();
    let prevPerf = startPerf;
    let greetingProgressOut = 0;
    let smoothFpsDt = 1 / 60;
    let activeDpr = quality.maxDpr;
    let dprCheckTimer = 0;

    const renderLoop = (nowPerf: number) => {
      rafId = requestAnimationFrame(renderLoop);
      const rawDt = (nowPerf - prevPerf) * 0.001;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      prevPerf = nowPerf;
      const elapsed = (nowPerf - startPerf) * 0.001;

      // Adaptive DPR step-down if a phone thermal-throttles or dips below ~38 FPS
      if (activeDpr > 1.0 && rawDt < 0.25) {
        smoothFpsDt += (rawDt - smoothFpsDt) * 0.06;
        dprCheckTimer += dt;
        if (dprCheckTimer > 2.2 && smoothFpsDt > 0.026) {
          dprCheckTimer = 0;
          activeDpr = Math.max(1.0, +(activeDpr - 0.15).toFixed(2));
          renderer.setPixelRatio(activeDpr);
          snowfall.setPixelRatio(activeDpr);
        }
      }

      const aspect = Math.max(
        0.45,
        (container.clientWidth || window.innerWidth) /
          Math.max(1, container.clientHeight || window.innerHeight)
      );
      const baseZ = aspect < 0.78 ? 22.8 : aspect < 1.1 ? 19.6 : EXPERIENCE_CONFIG.baseCameraZ;

      // Critically-damped pointer parallax
      pointerSmooth.x = damp(pointerSmooth.x, pointerTarget.x, 4.0, dt);
      pointerSmooth.y = damp(pointerSmooth.y, pointerTarget.y, 4.0, dt);

      mainEngine.setTime(elapsed);
      mainEngine.setParallax(pointerSmooth.x, pointerSmooth.y);
      waveEngine.setParallax(pointerSmooth.x, pointerSmooth.y);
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

      // Continuous winter snowfall softly energized by live music energy & beat sparkles
      const continuousWind = 0.3 + Math.sin(elapsed * 0.14) * 0.2 + audio.energy * 0.28;
      snowfall.update(
        elapsed,
        enteredRef.current ? 0.88 + audio.high * 0.14 : 0.8,
        continuousWind,
        0.88 + beatPulse * 0.22
      );

      // Target visual parameters (smoothly damped every frame)
      let tMainAlpha = 0.86;
      let tWaveOpacity = 0;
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
            tMainAlpha = 0.96 - easedMorph * 0.68;
            tStreakAlpha = morphBell * 0.52;
            tOrnamentAlpha = 0.22;
            tFloorAlpha = 0.92 * (1 - easedMorph) + 0.14;
            tStarAlpha = 1 - smootherstep(easedMorph * 1.4);
            tReindeerVis = smootherstep((easedMorph - 0.48) / 0.52) * 0.65;
            tCamZ = baseZ + 0.25;
            tWarmth = 0.55;
            tAurora = 1.18;
            tTransEnergy = morphBell * 0.95;
            tFlowX = 1.05;
            tFlowY = 0.18; // rightward winter wind carries dissolving pine into the reindeer
            tFog = morphBell * 0.72;
            tAuroraPulse = morphBell * 0.8;
            tFrostBloom = morphBell * 0.62;
            tRotY = Math.sin(elapsed * 0.22) * 0.12;
            accentTarget.set(DG_COLORS.glacierCyan);
            break;

          case 'reindeer_glide': {
            story.reindeerProgress = beatProgress;
            const exitBlend = smootherstep((beatProgress - 0.76) / 0.24);
            tMainAlpha = 0.24 + exitBlend * 0.1;
            tFloorAlpha = 0.16;
            tOrnamentAlpha = 0.14;
            tStreakAlpha = 0.18 + exitBlend * 0.24;
            tReindeerVis =
              smootherstep(Math.min(1, beatProgress * 4.5)) *
              (1 - smootherstep(Math.max(0, (beatProgress - 0.82) / 0.18)));
            tSantaVis = smootherstep((beatProgress - 0.84) / 0.16) * 0.45;
            tCamX = -0.35 + beatProgress * 0.7 + pointerSmooth.x * 0.25;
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
            const exitBlend = smootherstep((beatProgress - 0.78) / 0.22);
            tMainAlpha = 0.2 + exitBlend * 0.26;
            tFloorAlpha = 0.12;
            tOrnamentAlpha = 0.18;
            tStreakAlpha = 0.24 + exitBlend * 0.25;
            tSantaVis =
              smootherstep(Math.min(1, beatProgress * 5.0)) *
              (1 - smootherstep(Math.max(0, (beatProgress - 0.84) / 0.16)));
            tWaveOpacity = exitBlend * 0.34;
            tCamX = -0.4 + beatProgress * 0.8 + pointerSmooth.x * 0.25;
            tCamZ = baseZ + 0.65;
            tCamY = 0.35;
            tWarmth = 0.62;
            tAurora = 1.15;
            tTransEnergy = exitBlend * 0.75;
            tFlowX = 0.25;
            tFlowY = -0.82; // cascading snow curtain settles from sky flight into the aurora ocean
            tFog = exitBlend * 0.58;
            tAuroraPulse = exitBlend * 0.85;
            tFrostBloom = exitBlend * 0.48;
            tRotY = Math.sin(elapsed * 0.14) * 0.06;
            accentTarget.set(DG_COLORS.auroraViolet);
            break;
          }

          case 'wave_bell':
          case 'wave_snowflake':
          case 'wave_candycane':
          case 'wave_ornament':
            tMainAlpha = 0.96;
            tWaveOpacity =
              beat.id === 'wave_bell' ? 0.35 + easedMorph * 0.57 : 0.92;
            tStreakAlpha = 0.38 + morphBell * 0.22;
            tOrnamentAlpha = 0.24;
            tFloorAlpha = 0.1;
            tCamZ = baseZ - 0.45;
            tCamY = 0.45 + Math.sin(elapsed * 0.32) * 0.12;
            tLookY = 0.2;
            tWarmth = 0.6;
            tAurora = 1.3;
            tTransEnergy = morphBell * 0.62;
            tFlowX = 0;
            tFlowY = 0.18;
            tWaveAmp = morphBell * 0.38; // harmonic wave ripple carries sculptures smoothly into each other
            tFog = morphBell * 0.32;
            tAuroraPulse = morphBell * 0.65;
            tFrostBloom = morphBell * 0.42;
            tRotY = Math.sin(elapsed * 0.42) * 0.26;
            accentTarget.set(DG_COLORS.borealisTeal);
            break;

          case 'greeting_form':
            tMainAlpha = 0.96;
            tWaveOpacity = (1 - easedMorph) * 0.85;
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
            tWaveOpacity = 0;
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
            tMainAlpha = 0.16;
            tWaveOpacity = 0;
            tFloorAlpha = 0.14;
            tOrnamentAlpha = 0.08;
            tStreakAlpha = Math.sin(Math.max(0, Math.min(1, (p - 0.3) / 0.4)) * Math.PI) * 0.24;
            // Gentle cinema push-in as the pure D/G portrait crystallizes into sharp focus
            tCamZ =
              baseZ +
              1.0 -
              smootherstep(p / 0.25) * 0.4 -
              smootherstep((p - 0.62) / 0.25) * 0.72 +
              (aspect < 0.78 ? 4.8 : 0);
            tCamY = 0.34;
            tLookY = 0.34;
            tWarmth = 0.48;
            tAurora = 1.08;
            tAuroraPulse = Math.sin(Math.max(0, Math.min(1, (p - 0.28) / 0.42)) * Math.PI) * 0.58;
            tFrostBloom = 0.22 + smootherstep((p - 0.66) / 0.22) * 0.28;
            tFinaleOpacity = 1.0;
            accentTarget.set(DG_COLORS.iceBlue);

            // Phase 1 (0.00 - 0.13): Original photo displayed crisply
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
            greetingProgressOut = easedMorph;
            tMainAlpha = 0.16 + easedMorph * 0.7;
            tWaveOpacity = 0;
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

        // Beat-snapped progression: advance right on the next live musical beat after
        // the scene finishes its natural morph + hold (with 0.85s ceiling if muted/quiet)
        const overtime = story.beatElapsed - totalBeatSpan;
        if (
          overtime >= 0 &&
          (!audio.isPlaying || audio.isBeatFrame || overtime >= 0.85)
        ) {
          const nextIdx = (story.beatIndex + 1) % STORY_FLOW.length;
          enterBeat(nextIdx);
        }
      }

      // Critically-damped interpolation across every visual parameter (butter-smooth!)
      smooth.mainAlpha = damp(smooth.mainAlpha, tMainAlpha, 3.2, dt);
      smooth.waveOpacity = damp(smooth.waveOpacity, tWaveOpacity, 2.4, dt);
      smooth.floorAlpha = damp(smooth.floorAlpha, tFloorAlpha, 2.6, dt);
      smooth.starAlpha = damp(smooth.starAlpha, tStarAlpha, 2.8, dt);
      smooth.streakAlpha = damp(smooth.streakAlpha, tStreakAlpha, 2.6, dt);
      smooth.ornamentAlpha = damp(smooth.ornamentAlpha, tOrnamentAlpha, 2.4, dt);
      smooth.monogramAlpha = damp(smooth.monogramAlpha, tMonogramAlpha, 2.8, dt);
      smooth.reindeerVis = damp(smooth.reindeerVis, tReindeerVis, 3.5, dt);
      smooth.santaVis = damp(smooth.santaVis, tSantaVis, 3.5, dt);
      smooth.camX = damp(smooth.camX, tCamX, 1.8, dt);
      smooth.camY = damp(smooth.camY, tCamY, 1.8, dt);
      smooth.camZ = damp(smooth.camZ, tCamZ, 1.7, dt);
      smooth.lookY = damp(smooth.lookY, tLookY, 1.8, dt);
      smooth.rotY = damp(smooth.rotY, tRotY, 2.6, dt);
      smooth.warmth = damp(smooth.warmth, tWarmth, 2.0, dt);
      smooth.aurora = damp(smooth.aurora, tAurora, 2.0, dt);
      smooth.transEnergy = damp(smooth.transEnergy, tTransEnergy, 3.0, dt);
      smooth.flowX = damp(smooth.flowX, tFlowX, 2.4, dt);
      smooth.flowY = damp(smooth.flowY, tFlowY, 2.4, dt);
      smooth.waveAmp = damp(smooth.waveAmp, tWaveAmp, 2.8, dt);
      smooth.fog = damp(smooth.fog, tFog, 2.2, dt);
      smooth.auroraPulse = damp(smooth.auroraPulse, tAuroraPulse, 2.4, dt);
      smooth.frostBloom = damp(smooth.frostBloom, tFrostBloom, 2.5, dt);
      smooth.finaleOpacity = damp(smooth.finaleOpacity, tFinaleOpacity, 3.0, dt);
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

      waveEngine.update(
        elapsed,
        smooth.waveOpacity,
        1.0 + audio.bass * 0.42 + beatPulse * 0.22,
        0.85 + Math.sin(elapsed * 0.72) * 0.15 + beatPulse * 0.48
      );
      reindeerScene.update(elapsed, story.reindeerProgress, smooth.reindeerVis, reducedMotion, beatPulse, audio.high);
      santaScene.update(elapsed, story.santaProgress, smooth.santaVis, reducedMotion, beatPulse, audio.high);
      giftScene.update(
        elapsed,
        story.santaProgress,
        smooth.santaVis,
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
    rafId = requestAnimationFrame(renderLoop);

    // If already entered on mount, begin immediately at beat 0
    if (enteredRef.current) {
      enterBeat(0);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      triggerStartRef.current = null;

      mainEngine.dispose();
      waveEngine.dispose();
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
