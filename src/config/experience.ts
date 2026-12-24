export type StoryChapterId =
  | 'opening'
  | 'tree'
  | 'reindeer'
  | 'santa'
  | 'greeting';

export interface SceneDefinition {
  id: StoryChapterId;
  index: number;
  label: string;
  shortTitle: string;
}

export const DG_COLORS = {
  // Arctic Twilight & Glacial Ice Palette
  arcticAbyss: '#071422',
  deepGreen: '#0B243D',
  glacialNavy: '#0E2740',
  frostSlate: '#1B4366',
  emerald: '#2B6E94',
  emeraldBright: '#7DD3FC',
  gold: '#9ED8F5',
  goldBright: '#E8F5FF',
  goldDeep: '#4B82A8',
  iceBlue: '#7DD3FC',
  glacierCyan: '#BAE6FD',
  borealisTeal: '#5EEAD4',
  auroraViolet: '#A5B4FC',
  frostSilver: '#DCE8F5',
  snow: '#F5FAFF',
  midnight: '#071422',
  warmRed: '#C82A55',
  redBright: '#F45B82',
} as const;

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export function withBasePath(assetPath: string): string {
  if (!assetPath.startsWith('/')) return assetPath;
  return `${BASE_PATH}${assetPath}`;
}

export const EXPERIENCE_CONFIG = {
  brandName: 'DG',
  tagline: 'Christmas, Written in D & G.',
  defaultRecipientName: 'NIRBHAY VERMA',
  greetingTitle: 'MERRY CHRISTMAS',
  greetingSubtitle: 'Wishing You a Magical Christmas!',
  greetingSignature: 'Made with Love & DG Magic.',
  cameraFov: 44,
  baseCameraZ: 17.5,
} as const;

export const SCENES: readonly SceneDefinition[] = [
  { id: 'greeting', index: 1, label: 'Chapter I', shortTitle: 'Winter Greeting' },
  { id: 'opening', index: 2, label: 'Chapter II', shortTitle: 'Frost Awakening' },
  { id: 'tree', index: 3, label: 'Chapter III', shortTitle: 'Frosted DG Pine Forest' },
  { id: 'reindeer', index: 4, label: 'Chapter IV', shortTitle: 'Glacial DG Reindeer' },
  { id: 'santa', index: 5, label: 'Chapter V', shortTitle: "Santa's Arctic Flight" },
] as const;

export interface QualityProfile {
  tier: 'high' | 'medium' | 'low';
  isMobile: boolean;
  mainParticleCount: number;
  snowCount: number;
  starCount: number;
  maxDpr: number;
  enableExtrudedHero: boolean;
  sizeScale: number;
}

export interface GpuHint {
  renderer?: string;
  isSoftware?: boolean;
  isWeakGpu?: boolean;
}

export function detectQualityProfile(reducedMotion: boolean, gpuHint?: GpuHint): QualityProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'high',
      isMobile: false,
      mainParticleCount: 9000,
      snowCount: 800,
      starCount: 600,
      maxDpr: 1.5,
      enableExtrudedHero: true,
      sizeScale: 1.12,
    };
  }

  const isMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 6;
  const dpr = window.devicePixelRatio || 1;
  const isSoftware = gpuHint?.isSoftware ?? false;
  const isWeakGpu = gpuHint?.isWeakGpu ?? false;

  if (isSoftware || reducedMotion || (isMobile && (cores <= 4 || memory <= 4))) {
    return {
      tier: 'low',
      isMobile,
      mainParticleCount: isSoftware ? 1800 : isMobile ? 2000 : 2800,
      snowCount: isSoftware ? 100 : isMobile ? 120 : 180,
      starCount: isSoftware ? 100 : isMobile ? 120 : 180,
      maxDpr: isSoftware ? 0.85 : isMobile ? 0.9 : 1.0,
      enableExtrudedHero: false,
      sizeScale: isMobile || isSoftware ? 1.28 : 1.18,
    };
  }

  if (isMobile) {
    return {
      tier: 'medium',
      isMobile: true,
      mainParticleCount: 2800,
      snowCount: 180,
      starCount: 180,
      maxDpr: Math.min(dpr, 1.0),
      enableExtrudedHero: false,
      sizeScale: 1.24,
    };
  }

  // Integrated / legacy desktop GPUs (e.g. Intel HD Graphics 4600, UHD, low-VRAM laptops)
  if (isWeakGpu) {
    return {
      tier: 'medium',
      isMobile: false,
      mainParticleCount: 3600,
      snowCount: 260,
      starCount: 220,
      maxDpr: 1.0,
      enableExtrudedHero: false,
      sizeScale: 1.18,
    };
  }

  if (cores <= 4 || memory <= 4) {
    return {
      tier: 'medium',
      isMobile: false,
      mainParticleCount: 5400,
      snowCount: 440,
      starCount: 360,
      maxDpr: Math.min(dpr, 1.25),
      enableExtrudedHero: false,
      sizeScale: 1.1,
    };
  }

  return {
    tier: 'high',
    isMobile: false,
    mainParticleCount: 9000,
    snowCount: 800,
    starCount: 600,
    maxDpr: Math.min(dpr, 1.5),
    enableExtrudedHero: true,
    sizeScale: 1.0,
  };
}
