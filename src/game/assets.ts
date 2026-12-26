import type { HeroId, HeroProfile, PlayerSlotConfig } from './types';

export const TITLE_KEY_ART_URL = '/src/assets/images/title_bg_1795793368052.jpg';

export const HERO_PROFILES: Record<HeroId, HeroProfile> = {
  arka: {
    id: 'arka',
    name: 'Arka',
    roleTitle: 'Ahli Matematika',
    specialtyWorld: 'math',
    specialtyLabel: 'Bonus +25 poin di Math World',
    accentColor: '#2563EB',
    accentDark: '#1E3A8A',
    portraitUrl: '/src/assets/images/hero_arka_1795793369161.jpg',
    controlLabel: 'WASD',
    interactKeyLabel: 'E',
  },
  nadia: {
    id: 'nadia',
    name: 'Nadia',
    roleTitle: 'Ilmuwan Muda',
    specialtyWorld: 'science',
    specialtyLabel: 'Bonus +25 poin di Science Lab',
    accentColor: '#0D9488',
    accentDark: '#134E4A',
    portraitUrl: '/src/assets/images/hero_nadia_1795793369202.jpg',
    controlLabel: 'Panah',
    interactKeyLabel: 'Enter',
  },
  bima: {
    id: 'bima',
    name: 'Bima',
    roleTitle: 'Penjelajah Sejarah',
    specialtyWorld: 'history',
    specialtyLabel: 'Bonus +25 poin di History Land',
    accentColor: '#D97706',
    accentDark: '#78350F',
    portraitUrl: '/src/assets/images/hero_bima_1795793369824.jpg',
    controlLabel: 'IJKL',
    interactKeyLabel: 'U',
  },
  sari: {
    id: 'sari',
    name: 'Sari',
    roleTitle: 'Penjaga Alam',
    specialtyWorld: 'eco',
    specialtyLabel: 'Bonus +25 poin di Eco World',
    accentColor: '#16A34A',
    accentDark: '#14532D',
    portraitUrl: '/src/assets/images/hero_sari_1795793370244.jpg',
    controlLabel: 'TFGH',
    interactKeyLabel: 'R',
  },
};

export const HERO_LIST: HeroProfile[] = [
  HERO_PROFILES.arka,
  HERO_PROFILES.nadia,
  HERO_PROFILES.bima,
  HERO_PROFILES.sari,
];

export const DEFAULT_PLAYER_SLOTS: PlayerSlotConfig[] = [
  { slotIndex: 0, heroId: 'arka', controlMode: 'human', enabled: true },
  { slotIndex: 1, heroId: 'nadia', controlMode: 'bot', enabled: true },
  { slotIndex: 2, heroId: 'bima', controlMode: 'bot', enabled: false },
  { slotIndex: 3, heroId: 'sari', controlMode: 'bot', enabled: false },
];

export const SLOT_CONTROLS = [
  { move: 'WASD', interact: 'E', up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', action: 'KeyE' },
  { move: 'Panah', interact: 'Enter', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', action: 'Enter' },
  { move: 'IJKL', interact: 'U', up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', action: 'KeyU' },
  { move: 'TFGH', interact: 'Y', up: 'KeyT', down: 'KeyG', left: 'KeyF', right: 'KeyH', action: 'KeyY' },
] as const;
