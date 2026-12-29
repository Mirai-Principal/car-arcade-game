import * as THREE from 'three';
import { AiDriver } from './game/ai/ai-driver';
import { FrameInput, SELECTABLE_CARS } from './game/models/game.models';
import { KART_CONSTANTS, KartEntity } from './game/physics/kart-controller';
import { GameStateService } from './game/services/game-state.service';
import { InputService } from './game/services/input.service';
import { RecordsService } from './game/services/records.service';
import { TrackSpline } from './game/track/track-spline';
import { TRACK_DEFINITIONS, getTrackDefinition } from './game/track/tracks.config';

const IDLE_INPUT: FrameInput = {
  throttle: 0,
  brake: 0,
  steer: 0,
  driftHeld: false,
  hopPressed: false,
  boostPressed: false,
  resetPressed: false,
};

describe('Turbo Drift GP Core', () => {
  it('initializes GameStateService and transitions race phases', () => {
    const state = new GameStateService();
    expect(state.phase()).toBe('menu');
    expect(state.muted()).toBe(false);

    state.selectCar('green');
    expect(state.selectedCarId()).toBe('green');

    state.startRace();
    expect(state.phase()).toBe('countdown');
    expect(state.raceNonce()).toBe(1);

    state.phase.set('racing');
    state.togglePause();
    expect(state.phase()).toBe('paused');
    state.togglePause();
    expect(state.phase()).toBe('racing');

    state.toggleMute();
    expect(state.muted()).toBe(true);

    state.restartRace();
    expect(state.phase()).toBe('countdown');
    expect(state.raceNonce()).toBe(2);

    state.returnToMenu();
    expect(state.phase()).toBe('menu');
  });

  it('builds a closed TrackSpline with minimap path, boost pads, ramps, and off-road projection', () => {
    const track = new TrackSpline();
    expect(track.samples.length).toBe(420);
    expect(track.totalLength).toBeGreaterThan(500);
    expect(track.boostPads.length).toBe(3);
    expect(track.ramps.length).toBeGreaterThanOrEqual(1);

    const minimap = track.getMinimapData();
    expect(minimap.path.startsWith('M ')).toBe(true);
    expect(minimap.path.endsWith('Z')).toBe(true);

    const centerSample = track.getSampleAtT(0.1);
    const onRoadProj = track.projectPoint(centerSample.point.clone());
    expect(onRoadProj.offRoad).toBe(false);

    const offRoadPos = centerSample.point
      .clone()
      .addScaledVector(centerSample.right, track.halfRoad + 3);
    const offRoadProj = track.projectPoint(offRoadPos);
    expect(offRoadProj.offRoad).toBe(true);
  });

  it('triggers CTR drift gauge fill and combo boost on timed input', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[0], true);
    kart.placeOnGrid(track, 5);
    kart.speed = 40;

    // Start drifting right, then widen arc with light counter-steer
    const startDriftFrame: FrameInput = {
      ...IDLE_INPUT,
      throttle: 1,
      steer: -1,
      driftHeld: true,
    };
    const holdDriftFrame: FrameInput = { ...startDriftFrame, steer: 0.4 };

    kart.step(startDriftFrame, 0.02, track, 3, 0);
    for (let i = 1; i < 45; i++) {
      kart.step(holdDriftFrame, 0.02, track, 3, i * 20);
    }

    expect(kart.isDrifting).toBe(true);
    expect(['good', 'perfect']).toContain(kart.driftZone);

    // Press Shift inside sweet spot
    kart.step({ ...holdDriftFrame, boostPressed: true }, 0.016, track, 3, 1000);

    expect(kart.driftCombo).toBe(1);
    expect(kart.boostReserve).toBeGreaterThan(0);
    expect(kart.speed).toBeGreaterThan(KART_CONSTANTS.BASE_MAX_SPEED);

    kart.dispose();
  });

  it('applies overrev stall penalty that caps speed and clears boost reserve', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[0], true);
    kart.placeOnGrid(track, 5);
    kart.grantBoost(2.0, KART_CONSTANTS.BOOST_MAX_SPEED);

    kart.applyStall(0.75);
    expect(kart.stallTimer).toBeCloseTo(0.75, 2);
    expect(kart.boostReserve).toBe(0);

    // Stepping with full throttle while stalled keeps speed capped around stall limit
    for (let i = 0; i < 15; i++) {
      kart.step({ ...IDLE_INPUT, throttle: 1 }, 0.03, track, 3, i * 30);
    }
    expect(kart.speed).toBeLessThanOrEqual(12.5);

    // After stall expires, kart accelerates normally again
    for (let i = 0; i < 40; i++) {
      kart.step({ ...IDLE_INPUT, throttle: 1 }, 0.03, track, 3, 500 + i * 30);
    }
    expect(kart.stallTimer).toBe(0);
    expect(kart.speed).toBeGreaterThan(30);

    kart.dispose();
  });

  it('resets kart immediately to track center and syncs visual transform', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[1], true);
    kart.placeOnGrid(track, 5);

    const sample = track.samples[10];
    kart.sampleIndex = 10;
    kart.position.set(sample.point.x + 9, sample.point.y + 3, sample.point.z - 5);
    kart.speed = 45;
    kart.wrongWay = true;
    kart.canTrick = true;
    kart.isDrifting = true;

    kart.step({ ...IDLE_INPUT, resetPressed: true }, 0.016, track, 3, 100);

    expect(kart.speed).toBe(0);
    expect(kart.wrongWay).toBe(false);
    expect(kart.canTrick).toBe(false);
    expect(kart.isDrifting).toBe(false);
    expect(kart.rootGroup.position.x).toBeCloseTo(sample.point.x, 4);
    expect(kart.rootGroup.position.z).toBeCloseTo(sample.point.z, 4);

    kart.dispose();
  });

  it('launches off ramp, accepts air trick, and grants trick boost on landing', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[0], true);
    const ramp = track.ramps[0];
    // Position just near the lip of the first ramp
    const lipT = (ramp.t + (ramp.length * 0.35) / track.totalLength) % 1;
    const lipSample = track.getSampleAtT(lipT);
    kart.position.set(
      lipSample.point.x + lipSample.right.x * ramp.lateralOffset,
      lipSample.point.y + 0.08 + ramp.height * 0.85,
      lipSample.point.z + lipSample.right.z * ramp.lateralOffset,
    );
    kart.heading = Math.atan2(lipSample.tangent.x, lipSample.tangent.z);
    kart.speed = 48;
    kart.sampleIndex = Math.floor(lipT * track.sampleCount) % track.sampleCount;

    let trickBoostCalled = false;
    kart.step({ ...IDLE_INPUT, throttle: 1 }, 0.016, track, 3, 100);
    expect(kart.isGrounded).toBe(false);
    expect(kart.canTrick).toBe(true);

    // Perform trick in mid-air
    kart.step({ ...IDLE_INPUT, throttle: 1, hopPressed: true }, 0.016, track, 3, 120);
    expect(kart.trickDone).toBe(true);
    expect(kart.pendingTrickBoost).toBe(true);

    // Simulate until landing
    for (let i = 0; i < 120 && !kart.isGrounded; i++) {
      kart.step({ ...IDLE_INPUT, throttle: 1 }, 0.02, track, 3, 140 + i * 20, 1, {
        onTrickBoost: () => {
          trickBoostCalled = true;
        },
      });
    }

    expect(kart.isGrounded).toBe(true);
    expect(trickBoostCalled).toBe(true);
    expect(kart.boostReserve).toBeGreaterThan(0);

    kart.dispose();
  });

  it('tracks 4-sector laps accurately and triggers finish on final lap completion', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[2], true);
    kart.placeOnGrid(track, 5);

    const placeAtT = (t: number) => {
      const s = track.getSampleAtT(t);
      kart.position.copy(s.point).setY(s.point.y + 0.08);
      kart.heading = Math.atan2(s.tangent.x, s.tangent.z);
      kart.sampleIndex = Math.floor(t * track.sampleCount) % track.sampleCount;
      kart.speed = 30;
    };

    const laps: number[] = [];
    let finished = false;
    const cb = {
      onLapChange: (lap: number) => laps.push(lap),
      onFinish: () => {
        finished = true;
      },
    };

    // Complete 2 laps through all 4 sectors
    for (let lapRun = 0; lapRun < 2; lapRun++) {
      for (const sectorT of [0.05, 0.3, 0.55, 0.8, 0.02]) {
        placeAtT(sectorT);
        kart.step({ ...IDLE_INPUT, throttle: 1 }, 0.016, track, 2, (lapRun + 1) * 30000, 1, cb);
      }
    }

    expect(laps).toEqual([2]);
    expect(finished).toBe(true);
    expect(kart.finished).toBe(true);
    expect(kart.finishTimeMs).toBe(60000);

    kart.dispose();
  });

  it('computes bounded AI steering and rubber-banding speed multipliers', () => {
    const track = new TrackSpline();
    const ai = new AiDriver(2);
    const startSample = track.samples[5];

    const behindResult = ai.computeInput(
      {
        id: 'ai-2',
        positionX: startSample.point.x,
        positionZ: startSample.point.z,
        heading: Math.atan2(startSample.tangent.x, startSample.tangent.z),
        speed: 45,
        sampleIndex: 5,
        totalProgress: 0.2,
        isDrifting: false,
        driftGauge: 0,
        driftZone: 'none',
        isGrounded: true,
        canTrick: false,
        trickDone: false,
      },
      track,
      1.5, // Player far ahead
      1.0,
      0.016,
    );

    const aheadResult = ai.computeInput(
      {
        id: 'ai-2',
        positionX: startSample.point.x,
        positionZ: startSample.point.z,
        heading: Math.atan2(startSample.tangent.x, startSample.tangent.z),
        speed: 45,
        sampleIndex: 5,
        totalProgress: 2.0,
        isDrifting: false,
        driftGauge: 0,
        driftZone: 'none',
        isGrounded: true,
        canTrick: false,
        trickDone: false,
      },
      track,
      0.2, // Player far behind
      1.0,
      0.016,
    );

    expect(behindResult.input.steer).toBeGreaterThanOrEqual(-1);
    expect(behindResult.input.steer).toBeLessThanOrEqual(1);
    expect(behindResult.speedMultiplier).toBeGreaterThan(aheadResult.speedMultiplier);
  });

  it('handles keyboard inputs, one-shot presses, and pause callback lifecycle in InputService', () => {
    const inputService = new InputService();
    let pausedCount = 0;
    inputService.setPauseHandler(() => pausedCount++);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));

    const firstFrame = inputService.consumeFrameInput();
    expect(firstFrame.throttle).toBe(1);
    expect(firstFrame.driftHeld).toBe(true);
    expect(firstFrame.hopPressed).toBe(true);
    expect(firstFrame.boostPressed).toBe(true);
    expect(pausedCount).toBe(1);

    // One-shot flags must clear on subsequent frames while held keys remain active
    const secondFrame = inputService.consumeFrameInput();
    expect(secondFrame.throttle).toBe(1);
    expect(secondFrame.driftHeld).toBe(true);
    expect(secondFrame.hopPressed).toBe(false);
    expect(secondFrame.boostPressed).toBe(false);

    // Clearing pause handler prevents further callbacks
    inputService.setPauseHandler(null);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(pausedCount).toBe(1);

    window.dispatchEvent(new Event('blur'));
    const afterBlur = inputService.consumeFrameInput();
    expect(afterBlur.throttle).toBe(0);
    expect(afterBlur.driftHeld).toBe(false);

    inputService.ngOnDestroy();
  });

  it('disposes tagged model resources cleanly via KartEntity.dispose()', () => {
    const kart = new KartEntity(SELECTABLE_CARS[0], true);
    const geom = new THREE.BoxGeometry(1, 1, 1);
    geom.userData['disposeGeometry'] = true;
    const mat = new THREE.MeshStandardMaterial();
    mat.userData['disposeMaterial'] = true;
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geom, mat));
    kart.setModel(group);

    expect(() => kart.dispose()).not.toThrow();
    expect(kart.modelContainer.children.length).toBe(0);
  });

  it('builds all 3 themed circuits cleanly without self-intersections and updates selectedTrackId', () => {
    expect(TRACK_DEFINITIONS.length).toBe(3);

    const ids = new Set(TRACK_DEFINITIONS.map((t) => t.id));
    expect(ids.size).toBe(3);

    for (const def of TRACK_DEFINITIONS) {
      const spline = new TrackSpline(def);
      expect(spline.totalLength).toBeGreaterThan(600);
      expect(spline.boostPads.length).toBeGreaterThanOrEqual(3);
      expect(spline.ramps.length).toBeGreaterThanOrEqual(2);

      const minimap = spline.getMinimapData();
      expect(minimap.path.startsWith('M ')).toBe(true);
      expect(minimap.path.endsWith('Z')).toBe(true);

      // Verify non-adjacent spline samples stay safely separated (no road overlap)
      const n = spline.samples.length;
      const minClearanceSq = (def.wallOffset * 2) ** 2;
      for (let i = 0; i < n; i += 6) {
        const a = spline.samples[i].point;
        for (let j = i + 45; j < n; j += 6) {
          if (n - (j - i) < 45) continue;
          const b = spline.samples[j].point;
          const dSq = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
          expect(dSq).toBeGreaterThan(minClearanceSq);
        }
      }
    }

    const state = new GameStateService();
    state.assetsLoaded.set(true);
    state.selectTrack('neon-midnight');
    expect(state.selectedTrackId()).toBe('neon-midnight');
    expect(state.assetsLoaded()).toBe(false);
    expect(getTrackDefinition('unknown-id').id).toBe('emerald-bay');
  });

  it('persists best race time, best lap time, and best rank per circuit in localStorage', () => {
    window.localStorage.clear();
    const records = new RecordsService();

    expect(records.getRecord('emerald-bay').bestRaceMs).toBeNull();
    expect(records.recordLap('emerald-bay', 28450, 'red')).toBe(true);
    expect(records.recordLap('emerald-bay', 29100, 'red')).toBe(false);
    expect(records.recordLap('emerald-bay', 27120, 'green')).toBe(true);

    const firstFinish = records.recordRaceFinish('emerald-bay', 86500, 2, 'green');
    expect(firstFinish.isNewRaceRecord).toBe(true);
    expect(firstFinish.isNewBestRank).toBe(true);

    const slowerFinish = records.recordRaceFinish('emerald-bay', 91000, 3, 'red');
    expect(slowerFinish.isNewRaceRecord).toBe(false);
    expect(slowerFinish.isNewBestRank).toBe(false);

    const fasterFinish = records.recordRaceFinish('emerald-bay', 83200, 1, 'orange');
    expect(fasterFinish.isNewRaceRecord).toBe(true);
    expect(fasterFinish.isNewBestRank).toBe(true);

    // Reloading service reads persisted records from localStorage
    const reloaded = new RecordsService();
    const saved = reloaded.getRecord('emerald-bay');
    expect(saved.bestRaceMs).toBe(83200);
    expect(saved.bestRaceCarId).toBe('orange');
    expect(saved.bestLapMs).toBe(27120);
    expect(saved.bestLapCarId).toBe('green');
    expect(saved.bestRank).toBe(1);
    expect(saved.racesCompleted).toBe(3);

    reloaded.clearRecords();
    expect(reloaded.getRecord('emerald-bay').bestRaceMs).toBeNull();
  });
});
