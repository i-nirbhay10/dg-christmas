export type StoryChapterId =
  | 'opening'
  | 'tree'
  | 'reindeer'
  | 'santa'
  | 'waves'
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
  { id: 'opening', index: 1, label: 'Chapter I', shortTitle: 'Frost Awakening' },
  { id: 'tree', index: 2, label: 'Chapter II', shortTitle: 'Frosted DG Pine Forest' },
  { id: 'reindeer', index: 3, label: 'Chapter III', shortTitle: 'Glacial DG Reindeer' },
  { id: 'santa', index: 4, label: 'Chapter IV', shortTitle: "Santa's Arctic Flight" },
  { id: 'waves', index: 5, label: 'Chapter V', shortTitle: 'Frozen DG Aurora Waves' },
  { id: 'greeting', index: 6, label: 'Chapter VI', shortTitle: 'Winter Greeting' },
] as const;

export interface QualityProfile {
  tier: 'high' | 'medium' | 'low';
  mainParticleCount: number;
  waveParticleCount: number;
  snowCount: number;
  starCount: number;
  maxDpr: number;
  enableExtrudedHero: boolean;
}

export function detectQualityProfile(reducedMotion: boolean): QualityProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'high',
      mainParticleCount: 12000,
      waveParticleCount: 6400,
      snowCount: 1200,
      starCount: 750,
      maxDpr: 2,
      enableExtrudedHero: true,
    };
  }

  const isMobile =
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
  const dpr = window.devicePixelRatio || 1;

  if (reducedMotion || (isMobile && (cores <= 4 || memory <= 3))) {
    return {
      tier: 'low',
      mainParticleCount: 5400,
      waveParticleCount: 2800,
      snowCount: 500,
      starCount: 380,
      maxDpr: Math.min(dpr, 1.35),
      enableExtrudedHero: false,
    };
  }

  if (isMobile || cores <= 4 || memory <= 4) {
    return {
      tier: 'medium',
      mainParticleCount: 8400,
      waveParticleCount: 4400,
      snowCount: 860,
      starCount: 560,
      maxDpr: Math.min(dpr, 1.65),
      enableExtrudedHero: true,
    };
  }

  return {
    tier: 'high',
    mainParticleCount: 13200,
    waveParticleCount: 7200,
    snowCount: 1400,
    starCount: 920,
    maxDpr: Math.min(dpr, 2),
    enableExtrudedHero: true,
  };
}
