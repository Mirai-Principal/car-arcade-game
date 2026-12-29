import { BoostPadDef, RampDef } from './track-spline';

export type TrackDifficulty = 'Fácil' | 'Media' | 'Difícil';

export interface TrackHillDef {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface TrackPropDef {
  file: string;
  t: number;
  lateralOffset: number;
  scale: number;
  extraYaw?: number;
  yOffset?: number;
}

export interface TrackTheme {
  skyHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  ambientIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  dirIntensity: number;
  dirColorHex: string;
  groundColorA: string;
  groundColorB: string;
  hillColorHex: number;
  skirtColorHex: number;
  shoulderColorHex: number;
  asphaltBaseHex: string;
  asphaltShoulderHex: string;
  asphaltCenterLineHex: string;
  curbColorA: string;
  curbColorB: string;
  accentHex: string;
}

export interface TrackDefinition {
  id: string;
  name: string;
  subtitle: string;
  difficulty: TrackDifficulty;
  laps: number;
  roadWidth: number;
  wallOffset: number;
  controlPoints: [number, number, number][];
  boostPads: BoostPadDef[];
  ramps: RampDef[];
  hills: TrackHillDef[];
  props: TrackPropDef[];
  perimeterProps: {
    count: number;
    skipStartT: number;
    skipEndT: number;
    files: string[];
    scales: number[];
  };
  theme: TrackTheme;
}

export const TRACK_DEFINITIONS: TrackDefinition[] = [
  {
    id: 'emerald-bay',
    name: 'Emerald Bay Circuit',
    subtitle: 'Curvas amplias y saltos clásicos',
    difficulty: 'Fácil',
    laps: 3,
    roadWidth: 24,
    wallOffset: 17.5,
    controlPoints: [
      [0, 0, -55],
      [0, 0, 20],
      [0, 0, 88],
      [24, 0.5, 148],
      [88, 2.2, 168],
      [148, 4.5, 134],
      [172, 6.2, 66],
      [162, 5.2, -12],
      [132, 2.8, -82],
      [114, 1.0, -142],
      [64, 0, -172],
      [16, 0, -142],
    ],
    boostPads: [
      { t: 0.22, lateralOffset: -3.2, length: 10, width: 5.8 },
      { t: 0.58, lateralOffset: 3.0, length: 10, width: 5.8 },
      { t: 0.86, lateralOffset: 0.0, length: 10, width: 6.2 },
    ],
    ramps: [
      { t: 0.36, lateralOffset: 0, length: 15, width: 11.5, height: 3.4, launchVy: 17.5 },
      { t: 0.72, lateralOffset: -3.8, length: 11, width: 7.5, height: 2.3, launchVy: 14.0 },
    ],
    hills: [
      { x: -160, z: -120, r: 95, h: 42 },
      { x: -180, z: 120, r: 110, h: 50 },
      { x: 30, z: 320, r: 120, h: 55 },
      { x: 310, z: 160, r: 105, h: 48 },
      { x: 320, z: -100, r: 115, h: 52 },
      { x: 80, z: -320, r: 130, h: 60 },
    ],
    props: [
      { file: 'overheadLights.glb', t: 0.0, lateralOffset: 0, scale: 14.5, extraYaw: 0, yOffset: 0.0 },
      { file: 'flagCheckers.glb', t: 0.0, lateralOffset: -16.8, scale: 5.2, extraYaw: Math.PI * 0.5, yOffset: 0.0 },
      { file: 'flagCheckers.glb', t: 0.0, lateralOffset: 16.8, scale: 5.2, extraYaw: -Math.PI * 0.5, yOffset: 0.0 },
      { file: 'grandStandCovered.glb', t: 0.025, lateralOffset: 29, scale: 7.2, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'grandStand.glb', t: 0.975, lateralOffset: 29, scale: 7.2, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsGarage.glb', t: 0.02, lateralOffset: -29, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsOffice.glb', t: 0.97, lateralOffset: -29, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'tent.glb', t: 0.065, lateralOffset: -28, scale: 5.5, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'tentRoofDouble.glb', t: 0.08, lateralOffset: 28, scale: 5.5, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'bannerTowerRed.glb', t: 0.17, lateralOffset: 25, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'billboard.glb', t: 0.24, lateralOffset: -24, scale: 6.0, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerGreen.glb', t: 0.36, lateralOffset: 25, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'billboard.glb', t: 0.45, lateralOffset: 24, scale: 6.0, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerRed.glb', t: 0.59, lateralOffset: -24, scale: 6.2, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'grandStand.glb', t: 0.67, lateralOffset: 28, scale: 6.8, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'billboard.glb', t: 0.78, lateralOffset: -24, scale: 6.0, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerGreen.glb', t: 0.87, lateralOffset: 24, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.05, lateralOffset: 19.2, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.1, lateralOffset: -19.2, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.35, lateralOffset: -19.2, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.37, lateralOffset: 19.2, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.92, lateralOffset: 19.2, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostLarge.glb', t: 0.92, lateralOffset: -19.2, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
    ],
    perimeterProps: {
      count: 40,
      skipStartT: 0.09,
      skipEndT: 0.93,
      files: ['treeLarge.glb', 'treeSmall.glb', 'treeSmall.glb'],
      scales: [7.2, 6.2, 6.2],
    },
    theme: {
      skyHex: '#56a8f5',
      fogHex: '#93c5fd',
      fogNear: 180,
      fogFar: 560,
      ambientIntensity: 0.62,
      hemiSkyHex: '#bae6fd',
      hemiGroundHex: '#15803d',
      hemiIntensity: 0.85,
      dirIntensity: 1.85,
      dirColorHex: '#ffffff',
      groundColorA: '#22c55e',
      groundColorB: '#16a34a',
      hillColorHex: 0x15803d,
      skirtColorHex: 0x166534,
      shoulderColorHex: 0x4ade80,
      asphaltBaseHex: '#334155',
      asphaltShoulderHex: '#1e293b',
      asphaltCenterLineHex: '#fde047',
      curbColorA: '#ef4444',
      curbColorB: '#f8fafc',
      accentHex: '#22c55e',
    },
  },
  {
    id: 'sunset-canyon',
    name: 'Sunset Canyon Speedway',
    subtitle: 'Chicana rápida, crestas y derrapes largos',
    difficulty: 'Media',
    laps: 3,
    roadWidth: 23,
    wallOffset: 17.0,
    controlPoints: [
      [0, 0, -60],
      [0, 0, 20],
      [0, 0, 95],
      [48, 2.5, 165],
      [135, 6.0, 175],
      [195, 9.5, 115],
      [165, 6.5, 35],
      [105, 4.0, -5],
      [155, 5.5, -80],
      [175, 3.0, -165],
      [95, 1.0, -210],
      [18, 0, -155],
    ],
    boostPads: [
      { t: 0.19, lateralOffset: -3.0, length: 10, width: 5.8 },
      { t: 0.45, lateralOffset: 2.8, length: 10, width: 5.8 },
      { t: 0.68, lateralOffset: -2.5, length: 10, width: 5.8 },
      { t: 0.89, lateralOffset: 0.0, length: 10, width: 6.2 },
    ],
    ramps: [
      { t: 0.31, lateralOffset: 0.0, length: 15, width: 11.0, height: 3.6, launchVy: 18.0 },
      { t: 0.77, lateralOffset: 3.2, length: 12, width: 8.0, height: 2.5, launchVy: 14.8 },
    ],
    hills: [
      { x: -175, z: -140, r: 110, h: 55 },
      { x: -185, z: 130, r: 120, h: 62 },
      { x: 90, z: 340, r: 135, h: 68 },
      { x: 340, z: 135, r: 125, h: 64 },
      { x: 335, z: -150, r: 130, h: 60 },
      { x: 75, z: -360, r: 140, h: 72 },
    ],
    props: [
      { file: 'overheadRoundColored.glb', t: 0.0, lateralOffset: 0, scale: 14.5, extraYaw: 0, yOffset: 0.0 },
      { file: 'flagTankco.glb', t: 0.0, lateralOffset: -16.5, scale: 5.4, extraYaw: Math.PI * 0.5, yOffset: 0.0 },
      { file: 'flagTankco.glb', t: 0.0, lateralOffset: 16.5, scale: 5.4, extraYaw: -Math.PI * 0.5, yOffset: 0.0 },
      { file: 'grandStandAwning.glb', t: 0.025, lateralOffset: 28, scale: 7.2, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'grandStandRound.glb', t: 0.97, lateralOffset: 29, scale: 7.0, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsGarageClosed.glb', t: 0.02, lateralOffset: -28, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsOfficeCorner.glb', t: 0.97, lateralOffset: -28, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'tentLong.glb', t: 0.07, lateralOffset: -27, scale: 5.8, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'billboardDouble_exclusive.glb', t: 0.2, lateralOffset: 24, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'radarEquipment.glb', t: 0.34, lateralOffset: 26, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerRed.glb', t: 0.49, lateralOffset: -24, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'billboardDouble_exclusive.glb', t: 0.63, lateralOffset: 24, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'grandStandAwning.glb', t: 0.78, lateralOffset: -28, scale: 6.8, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'lightPostModern.glb', t: 0.05, lateralOffset: 19, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.31, lateralOffset: -19, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.55, lateralOffset: 19, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.91, lateralOffset: -19, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
    ],
    perimeterProps: {
      count: 28,
      skipStartT: 0.09,
      skipEndT: 0.93,
      files: ['pylon.glb', 'flagRed.glb', 'billboardLow.glb'],
      scales: [5.0, 5.2, 5.4],
    },
    theme: {
      skyHex: '#ea580c',
      fogHex: '#fdba74',
      fogNear: 170,
      fogFar: 540,
      ambientIntensity: 0.66,
      hemiSkyHex: '#fed7aa',
      hemiGroundHex: '#9a3412',
      hemiIntensity: 0.9,
      dirIntensity: 2.0,
      dirColorHex: '#ffedd5',
      groundColorA: '#d97706',
      groundColorB: '#b45309',
      hillColorHex: 0x9a3412,
      skirtColorHex: 0x7c2d12,
      shoulderColorHex: 0xf59e0b,
      asphaltBaseHex: '#3f3f46',
      asphaltShoulderHex: '#27272a',
      asphaltCenterLineHex: '#fef08a',
      curbColorA: '#f97316',
      curbColorB: '#fef3c7',
      accentHex: '#f97316',
    },
  },
  {
    id: 'neon-midnight',
    name: 'Neon Midnight GP',
    subtitle: 'Trazado nocturno técnico con triple rampa',
    difficulty: 'Difícil',
    laps: 3,
    roadWidth: 22,
    wallOffset: 16.5,
    controlPoints: [
      [0, 0, -65],
      [0, 0, 20],
      [0, 0, 100],
      [-45, 2.0, 168],
      [-135, 5.5, 185],
      [-195, 8.5, 115],
      [-150, 10.0, 35],
      [-195, 7.0, -55],
      [-155, 4.0, -145],
      [-75, 2.0, -195],
      [-15, 0.5, -145],
    ],
    boostPads: [
      { t: 0.16, lateralOffset: 2.5, length: 10, width: 5.8 },
      { t: 0.42, lateralOffset: -2.8, length: 10, width: 5.8 },
      { t: 0.64, lateralOffset: 2.8, length: 10, width: 5.8 },
      { t: 0.89, lateralOffset: 0.0, length: 10, width: 6.2 },
    ],
    ramps: [
      { t: 0.28, lateralOffset: 0.0, length: 14, width: 10.5, height: 3.3, launchVy: 17.2 },
      { t: 0.54, lateralOffset: -2.8, length: 12, width: 8.2, height: 2.6, launchVy: 15.2 },
      { t: 0.78, lateralOffset: 2.4, length: 12, width: 8.2, height: 2.5, launchVy: 14.8 },
    ],
    hills: [
      { x: 170, z: -120, r: 105, h: 52 },
      { x: 185, z: 140, r: 115, h: 56 },
      { x: -110, z: 345, r: 130, h: 64 },
      { x: -345, z: 110, r: 125, h: 60 },
      { x: -335, z: -145, r: 125, h: 58 },
      { x: -70, z: -345, r: 135, h: 66 },
    ],
    props: [
      { file: 'overheadRound.glb', t: 0.0, lateralOffset: 0, scale: 14.2, extraYaw: 0, yOffset: 0.0 },
      { file: 'lightColored.glb', t: 0.0, lateralOffset: -16.2, scale: 5.8, extraYaw: Math.PI * 0.5, yOffset: 0.0 },
      { file: 'lightColored.glb', t: 0.0, lateralOffset: 16.2, scale: 5.8, extraYaw: -Math.PI * 0.5, yOffset: 0.0 },
      { file: 'grandStandCoveredRound.glb', t: 0.03, lateralOffset: -28, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'grandStandCovered.glb', t: 0.96, lateralOffset: -28, scale: 7.0, extraYaw: Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsOfficeRoof.glb', t: 0.025, lateralOffset: 28, scale: 7.0, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'pitsGarage.glb', t: 0.97, lateralOffset: 28, scale: 7.0, extraYaw: -Math.PI * 0.5, yOffset: -0.3 },
      { file: 'camera_exclusive.glb', t: 0.14, lateralOffset: 22, scale: 6.0, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'billboardDouble_exclusive.glb', t: 0.25, lateralOffset: -24, scale: 6.2, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'radarEquipment.glb', t: 0.45, lateralOffset: 24, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerGreen.glb', t: 0.58, lateralOffset: -24, scale: 6.2, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'billboardDouble_exclusive.glb', t: 0.72, lateralOffset: 24, scale: 6.2, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'bannerTowerRed.glb', t: 0.86, lateralOffset: -24, scale: 6.2, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.08, lateralOffset: 18.5, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.22, lateralOffset: -18.5, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.36, lateralOffset: 18.5, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.5, lateralOffset: -18.5, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.66, lateralOffset: 18.5, scale: 6.5, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightPostModern.glb', t: 0.82, lateralOffset: -18.5, scale: 6.5, extraYaw: Math.PI * 0.5, yOffset: -0.2 },
      { file: 'lightRedDouble.glb', t: 0.93, lateralOffset: 18.5, scale: 6.0, extraYaw: -Math.PI * 0.5, yOffset: -0.2 },
    ],
    perimeterProps: {
      count: 26,
      skipStartT: 0.09,
      skipEndT: 0.93,
      files: ['lightPostModern.glb', 'flagGreen.glb', 'flagRed.glb'],
      scales: [6.0, 5.2, 5.2],
    },
    theme: {
      skyHex: '#0f172a',
      fogHex: '#1e1b4b',
      fogNear: 150,
      fogFar: 490,
      ambientIntensity: 0.52,
      hemiSkyHex: '#38bdf8',
      hemiGroundHex: '#312e81',
      hemiIntensity: 0.78,
      dirIntensity: 1.35,
      dirColorHex: '#c4b5fd',
      groundColorA: '#1e293b',
      groundColorB: '#0f172a',
      hillColorHex: 0x312e81,
      skirtColorHex: 0x1e1b4b,
      shoulderColorHex: 0x4338ca,
      asphaltBaseHex: '#18181b',
      asphaltShoulderHex: '#09090b',
      asphaltCenterLineHex: '#22d3ee',
      curbColorA: '#22d3ee',
      curbColorB: '#e879f9',
      accentHex: '#a855f7',
    },
  },
];

export function getTrackDefinition(id: string): TrackDefinition {
  return TRACK_DEFINITIONS.find((t) => t.id === id) ?? TRACK_DEFINITIONS[0];
}
