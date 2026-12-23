import { GameStateService } from './game/services/game-state.service';
import { SELECTABLE_CARS } from './game/models/game.models';
import { KART_CONSTANTS, KartEntity } from './game/physics/kart-controller';
import { TrackSpline } from './game/track/track-spline';

describe('Turbo Drift GP Core', () => {
  it('initializes GameStateService and transitions race phases', () => {
    const state = new GameStateService();
    expect(state.phase()).toBe('menu');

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

    state.returnToMenu();
    expect(state.phase()).toBe('menu');
  });

  it('builds a closed TrackSpline with minimap path, boost pads, and ramps', () => {
    const track = new TrackSpline();
    expect(track.samples.length).toBe(420);
    expect(track.totalLength).toBeGreaterThan(500);
    expect(track.boostPads.length).toBe(3);
    expect(track.ramps.length).toBeGreaterThanOrEqual(1);

    const minimap = track.getMinimapData();
    expect(minimap.path.startsWith('M ')).toBe(true);
    expect(minimap.path.endsWith('Z')).toBe(true);
  });

  it('triggers CTR drift gauge fill and combo boost on timed input', () => {
    const track = new TrackSpline();
    const kart = new KartEntity(SELECTABLE_CARS[0], true);
    kart.placeOnGrid(track, 5);
    kart.speed = 40;

    // Start drifting right, then widen arc with light counter-steer
    const startDriftFrame = {
      throttle: 1,
      brake: 0,
      steer: -1,
      driftHeld: true,
      hopPressed: false,
      boostPressed: false,
      resetPressed: false,
    };
    const holdDriftFrame = { ...startDriftFrame, steer: 0.4 };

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
  });
});
