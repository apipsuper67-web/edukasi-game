export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'level_clear'
  | 'victory'
  | 'game_over';

export type GradeLevel = 'SD' | 'SMP' | 'SMA-SMK';

export type WorldId = 'math' | 'science' | 'history' | 'eco';

export type HeroId = 'arka' | 'nadia' | 'bima' | 'sari';

export type PlayerControlMode = 'human' | 'bot';

export type WasteCategory = 'organik' | 'daur_ulang' | 'b3';

export interface HeroProfile {
  id: HeroId;
  name: string;
  roleTitle: string;
  specialtyWorld: WorldId;
  specialtyLabel: string;
  accentColor: string;
  accentDark: string;
  portraitUrl: string;
  controlLabel: string;
  interactKeyLabel: string;
}

export interface PlayerSlotConfig {
  slotIndex: number; // 0..3
  heroId: HeroId;
  controlMode: PlayerControlMode;
  enabled: boolean;
}

export interface QuizQuestion {
  id: string;
  world: WorldId;
  grade: GradeLevel;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  hint: string;
  explanation: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerEntity {
  slotIndex: number;
  heroId: HeroId;
  name: string;
  controlMode: PlayerControlMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  walkDistance: number;
  scaleX: number;
  scaleY: number;
  contribution: number;
  correctAnswers: number;
  hitFlashTimer: number;
  invulnTimer: number;
  carryingWasteId: string | null;
  carryingCategory: WasteCategory | null;
  carryingLabel: string | null;
  targetPos: Vec2 | null; // optional click-to-move target for P1
}

export interface PressurePlate {
  id: string;
  tx: number;
  ty: number;
  pairGroup: string;
  label: string;
  pressed: boolean;
  pressedBySlot: number | null;
}

export interface InteractiveStation {
  id: string;
  tx: number;
  ty: number;
  kind: 'quiz' | 'gate' | 'bin';
  label: string;
  solved: boolean;
  lockedByGroup?: string;
  unlocked: boolean;
  binCategory?: WasteCategory;
  binDeliveredCount?: number;
  questionIndex?: number;
}

export interface CollectibleItem {
  id: string;
  tx: number;
  ty: number;
  kind: 'gem' | 'waste';
  label: string;
  collected: boolean;
  wasteCategory?: WasteCategory;
  carriedBySlot?: number | null;
  points: number;
}

export interface HazardEntity {
  id: string;
  kind: 'patrol' | 'vent';
  x: number;
  y: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  speed: number;
  radius: number;
  phase: number;
  active: boolean;
  telegraph: number; // 0..1 warning intensity before firing
  label: string;
}

export interface LevelDefinition {
  index: number; // 0..3
  id: WorldId;
  title: string;
  subtitle: string;
  objectiveSummary: string;
  coopTip: string;
  keysRequired: number;
  gridWidth: number;
  gridHeight: number;
  // 0 = floor, 1 = wall/pillar, 2 = water/void barrier, 3 = accent path
  tiles: number[][];
  spawns: Array<{ tx: number; ty: number }>;
  plates: Array<Omit<PressurePlate, 'pressed' | 'pressedBySlot'>>;
  stations: Array<Omit<InteractiveStation, 'solved' | 'unlocked' | 'binDeliveredCount'>>;
  collectibles: Array<Omit<CollectibleItem, 'collected' | 'carriedBySlot'>>;
  hazards: Array<{
    id: string;
    kind: 'patrol' | 'vent';
    startTx: number;
    startTy: number;
    endTx: number;
    endTy: number;
    speed: number;
    label: string;
  }>;
  palette: {
    floorA: string;
    floorB: string;
    path: string;
    wallTop: string;
    wallSide: string;
    barrier: string;
    accent: string;
    ambientBg: string;
  };
}

export interface ActiveQuizPrompt {
  stationId: string;
  playerSlot: number;
  heroId: HeroId;
  question: QuizQuestion;
  hasSpecialtyBonus: boolean;
}

export interface PlayerHudSummary {
  slotIndex: number;
  heroId: HeroId;
  name: string;
  controlMode: PlayerControlMode;
  contribution: number;
  correctAnswers: number;
  carryingLabel: string | null;
  carryingCategory: WasteCategory | null;
}

export interface HudSnapshot {
  levelIndex: number;
  worldId: WorldId;
  levelTitle: string;
  levelSubtitle: string;
  objectiveText: string;
  teamScore: number;
  keysCollected: number;
  keysRequired: number;
  gateOpen: boolean;
  hearts: number;
  maxHearts: number;
  lastHeartDamageAt: number;
  elapsedSeconds: number;
  synergyActive: boolean;
  wasteSorted: number;
  wasteTotal: number;
  players: PlayerHudSummary[];
  nearbyPrompt: {
    playerSlot: number;
    label: string;
    actionKey: string;
    stationId: string;
    canInteract: boolean;
    hint?: string;
  } | null;
}

export interface RunSnapshot {
  teamName: string;
  grade: GradeLevel;
  levelIndex: number;
  worldTitle: string;
  teamScore: number;
  bestScore: number;
  elapsedSeconds: number;
  heartsRemaining: number;
  maxHearts: number;
  keysCollected: number;
  keysRequired: number;
  stars: number;
  players: PlayerHudSummary[];
  outcome: 'level_clear' | 'victory' | 'game_over';
}

export interface LeaderboardEntry {
  id: string;
  teamName: string;
  grade: GradeLevel;
  score: number;
  clearSeconds: number;
  playerCount: number;
  stars: number;
  dateLabel: string;
}
