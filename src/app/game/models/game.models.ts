export type GamePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type DriftZone = 'none' | 'charging' | 'good' | 'perfect' | 'missed';

export interface CarOption {
  id: string;
  name: string;
  subtitle: string;
  modelFile: string;
  colorHex: string;
  tintHex?: number;
  topSpeedStat: number; // 1-10
  driftStat: number; // 1-10
  accelStat: number; // 1-10
}

export const SELECTABLE_CARS: CarOption[] = [
  {
    id: 'red',
    name: 'Crimson Apex',
    subtitle: 'Equilibrado',
    modelFile: 'raceCarRed.glb',
    colorHex: '#ef4444',
    topSpeedStat: 8,
    driftStat: 8,
    accelStat: 8,
  },
  {
    id: 'green',
    name: 'Emerald Drift',
    subtitle: 'Rey del derrape',
    modelFile: 'raceCarGreen.glb',
    colorHex: '#22c55e',
    topSpeedStat: 7,
    driftStat: 10,
    accelStat: 8,
  },
  {
    id: 'orange',
    name: 'Solar Turbo',
    subtitle: 'Velocidad punta',
    modelFile: 'raceCarOrange.glb',
    colorHex: '#f97316',
    topSpeedStat: 10,
    driftStat: 7,
    accelStat: 7,
  },
  {
    id: 'white',
    name: 'Arctic GT',
    subtitle: 'Aceleración',
    modelFile: 'raceCarWhite.glb',
    colorHex: '#e2e8f0',
    topSpeedStat: 7,
    driftStat: 8,
    accelStat: 10,
  },
];

export const AI_EXTRA_CARS: CarOption[] = [
  {
    id: 'blue',
    name: 'Cobalt Bolt',
    subtitle: 'Rival IA',
    modelFile: 'raceCarWhite.glb',
    colorHex: '#2563eb',
    tintHex: 0x2563eb,
    topSpeedStat: 8,
    driftStat: 8,
    accelStat: 8,
  },
  {
    id: 'purple',
    name: 'Violet Nova',
    subtitle: 'Rival IA',
    modelFile: 'raceCarWhite.glb',
    colorHex: '#9333ea',
    tintHex: 0x9333ea,
    topSpeedStat: 8,
    driftStat: 7,
    accelStat: 9,
  },
];

export interface HudMinimapDot {
  id: string;
  x: number;
  y: number;
  color: string;
  isPlayer: boolean;
}

export interface HudState {
  speedKmh: number;
  maxSpeedKmh: number;
  rank: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedMs: number;
  isDrifting: boolean;
  driftGauge: number; // 0..1
  driftZone: DriftZone;
  driftCombo: number; // 0..3
  boostReserve: number; // seconds remaining
  startRevGauge: number; // 0..1 during countdown
  feedbackText: string;
  feedbackColor: string;
  goBanner: boolean;
  finalLapBanner: boolean;
  isAirborne: boolean;
  canTrick: boolean;
  minimapDots: HudMinimapDot[];
  wrongWay: boolean;
}

export interface RaceResult {
  id: string;
  name: string;
  colorHex: string;
  isPlayer: boolean;
  rank: number;
  finishTimeMs: number;
}

export interface RaceFinishSummary {
  trackId: string;
  totalTimeMs: number;
  bestLapMs: number | null;
  isNewRaceRecord: boolean;
  isNewLapRecord: boolean;
  isNewBestRank: boolean;
}

export interface FrameInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  driftHeld: boolean;
  hopPressed: boolean;
  boostPressed: boolean;
  resetPressed: boolean;
}

export const DEFAULT_HUD_STATE: HudState = {
  speedKmh: 0,
  maxSpeedKmh: 245,
  rank: 6,
  totalRacers: 6,
  lap: 1,
  totalLaps: 3,
  elapsedMs: 0,
  isDrifting: false,
  driftGauge: 0,
  driftZone: 'none',
  driftCombo: 0,
  boostReserve: 0,
  startRevGauge: 0,
  feedbackText: '',
  feedbackColor: '#facc15',
  goBanner: false,
  finalLapBanner: false,
  isAirborne: false,
  canTrick: false,
  minimapDots: [],
  wrongWay: false,
};
