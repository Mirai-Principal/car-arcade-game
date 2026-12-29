import {
  CUSTOM_ELEMENTS_SCHEMA,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { NgtArgs, beforeRender, extend } from 'angular-three';
import * as THREE from 'three';
import { AiDriver } from '../ai/ai-driver';
import {
  AI_EXTRA_CARS,
  CarOption,
  HudMinimapDot,
  RaceResult,
  SELECTABLE_CARS,
} from '../models/game.models';
import { KART_CONSTANTS, KartEntity } from '../physics/kart-controller';
import { AssetLoaderService } from '../services/asset-loader.service';
import { AudioService } from '../services/audio.service';
import { GameStateService } from '../services/game-state.service';
import { InputService } from '../services/input.service';
import { RecordsService } from '../services/records.service';
import { TrackBuildResult, buildTrack } from '../track/track-builder';
import { TrackSpline } from '../track/track-spline';
import { getTrackDefinition } from '../track/tracks.config';

extend(THREE);

@Component({
  selector: 'app-race-scene',
  standalone: true,
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <ngt-color attach="background" *args="[activeTheme().skyHex]" />
    <ngt-fog attach="fog" *args="[activeTheme().fogHex, activeTheme().fogNear, activeTheme().fogFar]" />

    <ngt-ambient-light [intensity]="activeTheme().ambientIntensity" />
    <ngt-hemisphere-light
      *args="[activeTheme().hemiSkyHex, activeTheme().hemiGroundHex, activeTheme().hemiIntensity]"
    />

    <ngt-directional-light
      #dirLight
      [position]="[90, 150, 70]"
      [color]="activeTheme().dirColorHex"
      [intensity]="activeTheme().dirIntensity"
      [castShadow]="true"
      (attached)="onDirLightAttached($event)"
    />

    <ngt-group #worldRoot (attached)="onWorldAttached($event)" />
  `,
})
export class RaceSceneComponent implements OnDestroy {
  private readonly worldRootRef = viewChild<ElementRef<THREE.Group>>('worldRoot');
  private readonly dirLightRef = viewChild<ElementRef<THREE.DirectionalLight>>('dirLight');
  private worldRoot: THREE.Object3D | null = null;
  private shadowConfigured = false;
  private destroyed = false;

  private readonly gameState = inject(GameStateService);
  private readonly inputService = inject(InputService);
  private readonly audioService = inject(AudioService);
  private readonly assetLoader = inject(AssetLoaderService);
  private readonly recordsService = inject(RecordsService);

  readonly activeTheme = computed(() => getTrackDefinition(this.gameState.selectedTrackId()).theme);

  private track = new TrackSpline(getTrackDefinition(this.gameState.selectedTrackId()));
  private trackBuild: TrackBuildResult | null = null;
  private builtForTrackId = '';
  private trackGeneration = 0;

  private karts: KartEntity[] = [];
  private aiDrivers = new Map<string, AiDriver>();
  private victoryAi = new AiDriver(0);

  private initialized = false;
  private elapsedRaceMs = 0;
  private lapStartMs = 0;
  private bestLapThisRaceMs: number | null = null;
  private newLapRecordThisRace = false;
  private totalTimeSec = 0;
  private countdownTimer = 0;
  private lastCountdownShown = 4;
  private startRevGauge = 0;
  private goBannerTimer = 0;

  private feedbackText = '';
  private feedbackColor = '#facc15';
  private feedbackTimer = 0;
  private finalLapBannerTimer = 0;
  private hudUpdateAccum = 0;
  private bumpCooldown = 0;

  // Camera smoothing helpers
  private readonly camPos = new THREE.Vector3(0, 18, -32);
  private readonly camLook = new THREE.Vector3(0, 2, 0);
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly desiredCamLook = new THREE.Vector3();
  private camInitialized = false;

  private totalLaps = 3;
  private builtForCarId = '';
  private lastResetNonce = -1;
  private rebuildGeneration = 0;

  constructor() {
    this.inputService.setPauseHandler(() => this.gameState.togglePause());

    // Push initial minimap data
    this.syncMinimap();

    // Initialize track & racers once worldRoot exists
    effect(() => {
      const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
      if (!this.initialized && root) {
        this.initializeWorld(root);
      }
    });

    // Rebuild track & grid whenever selected circuit changes
    effect(() => {
      const trackId = this.gameState.selectedTrackId();
      if (this.initialized && trackId !== this.builtForTrackId) {
        this.rebuildTrack(trackId);
      }
    });

    // Rebuild racers if player changes selected car
    effect(() => {
      const selectedId = this.gameState.selectedCarId();
      if (this.initialized && selectedId !== this.builtForCarId) {
        this.rebuildRacers(selectedId);
      }
    });

    // Reset grid when a race starts / restarts
    effect(() => {
      const nonce = this.gameState.raceNonce();
      const phase = this.gameState.phase();
      if (this.initialized && nonce !== this.lastResetNonce && (phase === 'countdown' || phase === 'racing')) {
        this.lastResetNonce = nonce;
        this.resetRaceState();
      }
    });

    // Main 60Hz render/simulation loop outside Angular change detection
    beforeRender(({ delta, camera, scene }) => {
      if (this.destroyed) return;

      if (!this.initialized) {
        const root = this.worldRoot ?? this.worldRootRef()?.nativeElement ?? scene;
        this.initializeWorld(root);
      }

      if (!this.shadowConfigured) {
        const dirLight = this.dirLightRef()?.nativeElement;
        if (dirLight) {
          this.configureDirLightShadow(dirLight);
        }
      }

      const phase = this.gameState.phase();
      const dt = Math.min(0.05, Math.max(0.001, delta));
      this.totalTimeSec += dt;
      this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

      // Animate shared boost pad scrolling chevrons once per frame
      if (this.trackBuild) {
        this.trackBuild.boostPadTexture.offset.y = -(this.totalTimeSec * 2.1) % 1;
        const emissivePulse = 1.2 + Math.sin(this.totalTimeSec * 8) * 0.35;
        for (const mat of this.trackBuild.boostPadMaterials) {
          mat.emissiveIntensity = emissivePulse;
        }
      }

      const player = this.karts.find((k) => k.isPlayer);

      if (phase === 'paused') {
        this.audioService.updateContinuous(false, 0, false, false, 0);
        return;
      }

      if (phase === 'menu') {
        this.audioService.updateContinuous(false, 0, false, false, 0);
        this.updateMenuCamera(camera as THREE.PerspectiveCamera, dt);
        return;
      }

      if (!player) return;

      if (this.feedbackTimer > 0) {
        this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
        if (this.feedbackTimer === 0) this.feedbackText = '';
      }
      if (this.goBannerTimer > 0) {
        this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
      }
      if (this.finalLapBannerTimer > 0) {
        this.finalLapBannerTimer = Math.max(0, this.finalLapBannerTimer - dt);
      }

      const frameInput = this.inputService.consumeFrameInput();

      if (phase === 'countdown') {
        this.stepCountdown(player, frameInput.throttle, dt);
        this.updateChaseCamera(camera as THREE.PerspectiveCamera, player, dt, 1.0);
        this.audioService.updateContinuous(true, this.startRevGauge * 0.75, false, false, 0);
        this.pushHudThrottled(player, dt, true);
        return;
      }

      if (phase === 'racing') {
        this.elapsedRaceMs += dt * 1000;
        this.stepRacing(player, frameInput, dt);
        this.updateChaseCamera(camera as THREE.PerspectiveCamera, player, dt, 1.0);
        this.audioService.updateContinuous(
          true,
          Math.abs(player.speed) / KART_CONSTANTS.BASE_MAX_SPEED,
          player.boostReserve > 0,
          player.isDrifting && player.isGrounded,
          player.driftGauge,
        );
        this.pushHudThrottled(player, dt, false);
        return;
      }

      if (phase === 'finished') {
        this.elapsedRaceMs += dt * 1000;
        this.stepVictoryCruise(player, dt);
        this.updateVictoryCamera(camera as THREE.PerspectiveCamera, player, dt);
        this.audioService.updateContinuous(false, 0, false, false, 0);
        this.pushHudThrottled(player, dt, false);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.rebuildGeneration++;
    this.inputService.setPauseHandler(null);
    this.audioService.updateContinuous(false, 0, false, false, 0);

    for (const k of this.karts) {
      this.worldRoot?.remove(k.rootGroup);
      k.dispose();
    }
    this.karts = [];
    this.aiDrivers.clear();

    if (this.trackBuild) {
      this.worldRoot?.remove(this.trackBuild.group);
      this.trackBuild.dispose();
      this.trackBuild = null;
    }
  }

  onDirLightAttached(event: { node: THREE.DirectionalLight }): void {
    if (event?.node) {
      this.configureDirLightShadow(event.node);
    }
  }

  onWorldAttached(event: { node: THREE.Group }): void {
    if (!event?.node) return;
    this.worldRoot = event.node;
    if (!this.initialized) {
      this.initializeWorld(event.node);
    }
  }

  private initializeWorld(root: THREE.Object3D): void {
    if (this.initialized || this.destroyed) return;
    this.worldRoot = root;
    this.initialized = true;
    this.setupWorld(root);
    const phase = this.gameState.phase();
    const nonce = this.gameState.raceNonce();
    if (nonce !== this.lastResetNonce && (phase === 'countdown' || phase === 'racing')) {
      this.lastResetNonce = nonce;
      this.resetRaceState();
    }
  }

  private configureDirLightShadow(light: THREE.DirectionalLight): void {
    if (this.shadowConfigured || !light.shadow) return;
    light.shadow.mapSize.set(2048, 2048);
    const cam = light.shadow.camera;
    cam.left = -240;
    cam.right = 240;
    cam.top = 240;
    cam.bottom = -240;
    cam.near = 10;
    cam.far = 450;
    cam.updateProjectionMatrix();
    light.shadow.bias = -0.0005;
    this.shadowConfigured = true;
  }

  private setupWorld(root: THREE.Object3D): void {
    const dirLight = this.dirLightRef()?.nativeElement;
    if (dirLight) {
      this.configureDirLightShadow(dirLight);
    }

    this.rebuildTrack(this.gameState.selectedTrackId(), root);
    this.rebuildRacers(this.gameState.selectedCarId());
  }

  private syncMinimap(): void {
    const minimap = this.track.getMinimapData();
    this.gameState.minimapPath.set(minimap.path);
    this.gameState.minimapStart.set(minimap.start);
  }

  private rebuildTrack(trackId: string, rootOverride?: THREE.Object3D): void {
    const root = rootOverride ?? this.worldRoot ?? this.worldRootRef()?.nativeElement;
    if (!root || this.destroyed) return;

    const generation = ++this.trackGeneration;
    if (this.trackBuild) {
      root.remove(this.trackBuild.group);
      this.trackBuild.dispose();
      this.trackBuild = null;
    }

    const def = getTrackDefinition(trackId);
    this.builtForTrackId = def.id;
    this.totalLaps = def.laps;
    this.track = new TrackSpline(def);
    this.syncMinimap();
    this.gameState.assetsLoaded.set(false);

    this.trackBuild = buildTrack(this.track, this.assetLoader);
    root.add(this.trackBuild.group);

    this.trackBuild.propsPromise.then(() => {
      if (!this.destroyed && generation === this.trackGeneration) {
        this.gameState.assetsLoaded.set(true);
      }
    });

    // Reposition existing karts onto the new circuit's starting grid
    if (this.karts.length > 0) {
      const player = this.karts.find((k) => k.isPlayer);
      const ais = this.karts.filter((k) => !k.isPlayer);
      ais.forEach((k, i) => k.placeOnGrid(this.track, i));
      player?.placeOnGrid(this.track, 5);
      this.updateRankings();
      this.camInitialized = false;
    }
  }

  private rebuildRacers(selectedCarId: string): void {
    const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
    if (!root || this.destroyed) return;

    const generation = ++this.rebuildGeneration;

    // Remove and dispose previous karts
    for (const k of this.karts) {
      root.remove(k.rootGroup);
      k.dispose();
    }
    this.karts = [];
    this.aiDrivers.clear();

    this.builtForCarId = selectedCarId;

    const playerCar = SELECTABLE_CARS.find((c) => c.id === selectedCarId) ?? SELECTABLE_CARS[0];
    const otherCars: CarOption[] = [
      ...SELECTABLE_CARS.filter((c) => c.id !== playerCar.id),
      ...AI_EXTRA_CARS,
    ];

    // Grid slot 5 (back-right) for player so they overtake the pack!
    const playerKart = new KartEntity(playerCar, true, 'player', `${playerCar.name} (TÚ)`);
    playerKart.placeOnGrid(this.track, 5);
    this.karts.push(playerKart);
    root.add(playerKart.rootGroup);
    this.assetLoader.loadCarModel(playerCar.modelFile, playerCar.tintHex).then((model) => {
      if (this.destroyed || generation !== this.rebuildGeneration) {
        this.assetLoader.disposeObjectResources(model);
        return;
      }
      playerKart.setModel(model);
    });

    // 5 AI opponents on slots 0..4
    otherCars.slice(0, 5).forEach((car, idx) => {
      const kart = new KartEntity(car, false, `ai-${idx}`, car.name);
      kart.placeOnGrid(this.track, idx);
      this.karts.push(kart);
      this.aiDrivers.set(kart.id, new AiDriver(idx));
      root.add(kart.rootGroup);
      this.assetLoader.loadCarModel(car.modelFile, car.tintHex).then((model) => {
        if (this.destroyed || generation !== this.rebuildGeneration) {
          this.assetLoader.disposeObjectResources(model);
          return;
        }
        kart.setModel(model);
      });
    });

    this.updateRankings();
    this.camInitialized = false;
  }

  private resetRaceState(): void {
    const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
    if (!root) return;
    if (this.builtForTrackId !== this.gameState.selectedTrackId()) {
      this.rebuildTrack(this.gameState.selectedTrackId(), root);
    }
    if (this.builtForCarId !== this.gameState.selectedCarId()) {
      this.rebuildRacers(this.gameState.selectedCarId());
    }

    const player = this.karts.find((k) => k.isPlayer);
    const ais = this.karts.filter((k) => !k.isPlayer);
    ais.forEach((k, i) => k.placeOnGrid(this.track, i));
    player?.placeOnGrid(this.track, 5);

    this.elapsedRaceMs = 0;
    this.lapStartMs = 0;
    this.bestLapThisRaceMs = null;
    this.newLapRecordThisRace = false;
    this.countdownTimer = 3.6;
    this.lastCountdownShown = 4;
    this.startRevGauge = 0;
    this.goBannerTimer = 0;
    this.feedbackText = '';
    this.feedbackTimer = 0;
    this.finalLapBannerTimer = 0;
    this.camInitialized = false;
    this.updateRankings();

    // Ensure root has all karts attached
    for (const k of this.karts) {
      if (k.rootGroup.parent !== root) root.add(k.rootGroup);
    }
  }

  private recordPlayerLap(player: KartEntity): boolean {
    const lapTimeMs = Math.max(1, this.elapsedRaceMs - this.lapStartMs);
    this.lapStartMs = this.elapsedRaceMs;
    if (this.bestLapThisRaceMs === null || lapTimeMs < this.bestLapThisRaceMs) {
      this.bestLapThisRaceMs = Math.round(lapTimeMs);
    }
    const isNewRecord = this.recordsService.recordLap(
      this.track.definition.id,
      lapTimeMs,
      player.carOption.id,
    );
    if (isNewRecord) {
      this.newLapRecordThisRace = true;
    }
    return isNewRecord;
  }

  private stepCountdown(player: KartEntity, throttle: number, dt: number): void {
    this.countdownTimer -= dt;

    // Build start-boost rev gauge while holding accelerate
    if (throttle > 0.1) {
      this.startRevGauge = Math.min(1, this.startRevGauge + dt * 0.62);
    } else {
      this.startRevGauge = Math.max(0, this.startRevGauge - dt * 0.9);
    }

    // Subtle visual engine vibration on grid
    for (const k of this.karts) {
      const vib = k.isPlayer ? this.startRevGauge * 0.04 : 0.015;
      k.bodyGroup.position.y = Math.sin(this.totalTimeSec * 45) * vib;
    }

    const displayNum = this.countdownTimer > 0.6 ? Math.ceil(this.countdownTimer - 0.6) : 0;
    if (displayNum !== this.lastCountdownShown) {
      this.lastCountdownShown = displayNum;
      this.gameState.countdownValue.set(displayNum);
      if (displayNum === 0) {
        this.audioService.playCountdownBeep(true);
        this.goBannerTimer = 0.85;
        // Check Start Boost sweet spot (55% - 90%) and Overrev (> 90%) with no dead zone
        if (this.startRevGauge >= 0.55 && this.startRevGauge <= 0.9) {
          player.grantBoost(1.5, KART_CONSTANTS.BOOST_MAX_SPEED);
          this.showFeedback('¡SALIDA TURBO!', '#4ade80', 1.5);
          this.audioService.playCtrBoost(2, true);
        } else if (this.startRevGauge > 0.9) {
          player.applyStall(0.75);
          this.showFeedback('¡SOBRERREVOLUCIÓN!', '#f87171', 1.15);
          this.audioService.playBump();
        }
        this.gameState.phase.set('racing');
        this.hudUpdateAccum = 1; // Push GO! banner immediately on next HUD update
      } else {
        this.audioService.playCountdownBeep(false);
      }
    }
  }

  private stepRacing(
    player: KartEntity,
    playerInput: ReturnType<InputService['consumeFrameInput']>,
    dt: number,
  ): void {
    // Player physics step
    player.bodyGroup.position.y = 0;
    player.step(playerInput, dt, this.track, this.totalLaps, this.elapsedRaceMs, 1.0, {
      onHop: () => this.audioService.playHop(),
      onCtrBoost: (combo, perfect) => this.audioService.playCtrBoost(combo, perfect),
      onTrickBoost: () => this.audioService.playTrickBoost(),
      onBoostPad: () => this.audioService.playCtrBoost(1, false),
      onFeedback: (text, color) => this.showFeedback(text, color, 0.95),
      onLapChange: (lap, isFinal) => {
        const isNewLapRecord = this.recordPlayerLap(player);
        this.audioService.playLapComplete(isFinal);
        if (isFinal) {
          this.finalLapBannerTimer = 2.6;
          this.showFeedback('¡ÚLTIMA VUELTA!', '#fde047', 2.2);
        } else if (isNewLapRecord) {
          this.showFeedback('¡RÉCORD DE VUELTA!', '#c084fc', 1.8);
        } else {
          this.showFeedback(`VUELTA ${lap}/${this.totalLaps}`, '#38bdf8', 1.5);
        }
      },
      onFinish: () => {
        this.recordPlayerLap(player);
        this.audioService.playFinish();
        this.finalizeRaceResults();
        this.gameState.phase.set('finished');
      },
    });

    // AI physics steps
    for (const k of this.karts) {
      if (k.isPlayer) continue;
      k.bodyGroup.position.y = 0;
      const driver = this.aiDrivers.get(k.id);
      if (!driver) continue;

      const { input, speedMultiplier } = driver.computeInput(
        {
          id: k.id,
          positionX: k.position.x,
          positionZ: k.position.z,
          heading: k.heading,
          speed: k.speed,
          sampleIndex: k.sampleIndex,
          totalProgress: k.totalProgress,
          isDrifting: k.isDrifting,
          driftGauge: k.driftGauge,
          driftZone: k.driftZone,
          isGrounded: k.isGrounded,
          canTrick: k.canTrick,
          trickDone: k.trickDone,
        },
        this.track,
        player.totalProgress,
        this.totalTimeSec,
        dt,
      );
      k.step(input, dt, this.track, this.totalLaps, this.elapsedRaceMs, speedMultiplier);
    }

    this.resolveKartCollisions();
    this.updateRankings();
  }

  private stepVictoryCruise(player: KartEntity, dt: number): void {
    for (const k of this.karts) {
      const driver = this.aiDrivers.get(k.id) ?? this.victoryAi;
      const { input, speedMultiplier } = driver.computeInput(
        {
          id: k.id,
          positionX: k.position.x,
          positionZ: k.position.z,
          heading: k.heading,
          speed: k.speed,
          sampleIndex: k.sampleIndex,
          totalProgress: k.totalProgress,
          isDrifting: k.isDrifting,
          driftGauge: k.driftGauge,
          driftZone: k.driftZone,
          isGrounded: k.isGrounded,
          canTrick: k.canTrick,
          trickDone: k.trickDone,
        },
        this.track,
        player.totalProgress,
        this.totalTimeSec,
        dt,
      );
      k.step(input, dt, this.track, this.totalLaps, this.elapsedRaceMs, k.isPlayer ? 0.85 : speedMultiplier);
    }
    this.resolveKartCollisions();
  }

  private resolveKartCollisions(): void {
    const minDist = KART_CONSTANTS.COLLISION_RADIUS * 2;
    const minDistSq = minDist * minDist;
    const maxLat = this.track.wallOffset - 1.5;

    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i];
        const b = this.karts[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dy = Math.abs(b.position.y - a.position.y);
        const dSq = dx * dx + dz * dz;

        if (dSq > 0.0001 && dSq < minDistSq && dy < 2.2) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;

          a.position.x -= nx * overlap;
          a.position.z -= nz * overlap;
          b.position.x += nx * overlap;
          b.position.z += nz * overlap;

          // Mild arcade speed exchange on contact so bumps feel tangible
          const avgSpeed = (a.speed + b.speed) * 0.5;
          a.speed += (avgSpeed - a.speed) * 0.18;
          b.speed += (avgSpeed - b.speed) * 0.18;

          // Re-clamp against track guardrails so collisions cannot push karts outside walls
          for (const k of [a, b]) {
            const proj = this.track.projectPoint(k.position, k.sampleIndex);
            if (Math.abs(proj.lateralOffset) > maxLat) {
              const sign = proj.lateralOffset >= 0 ? 1 : -1;
              const push = Math.abs(proj.lateralOffset) - maxLat;
              k.position.x -= proj.right.x * sign * push;
              k.position.z -= proj.right.z * sign * push;
            }
            k.rootGroup.position.copy(k.position);
          }

          if ((a.isPlayer || b.isPlayer) && this.bumpCooldown <= 0) {
            this.audioService.playBump();
            this.bumpCooldown = 0.25;
          }
        }
      }
    }
  }

  private updateRankings(): void {
    const sorted = [...this.karts].sort((a, b) => b.totalProgress - a.totalProgress);
    sorted.forEach((k, idx) => {
      k.rank = idx + 1;
    });
  }

  private finalizeRaceResults(): void {
    const sorted = [...this.karts].sort((a, b) => b.totalProgress - a.totalProgress);
    let prevTimeMs = 0;

    const results: RaceResult[] = sorted.map((k, idx) => {
      // Estimate finish time for AI karts still on track while keeping times strictly monotonic with rank
      let timeMs = k.finishTimeMs;
      if (!k.finished) {
        const normalizedT = k.lap === 1 && k.highestSector === 0 && k.t > 0.85 ? k.t - 1 : k.t;
        const remainingLaps = Math.max(0.02, this.totalLaps - (k.lap - 1 + normalizedT));
        const estimatedMsPerLap = Math.max(22000, this.elapsedRaceMs / this.totalLaps);
        timeMs = Math.max(this.elapsedRaceMs + 150, this.elapsedRaceMs + remainingLaps * estimatedMsPerLap * 0.92);
        if (timeMs <= prevTimeMs) {
          timeMs = prevTimeMs + 180;
        }
      }
      const roundedTimeMs = Math.round(timeMs);
      prevTimeMs = Math.max(prevTimeMs, roundedTimeMs);

      return {
        id: k.id,
        name: k.name,
        colorHex: k.colorHex,
        isPlayer: k.isPlayer,
        rank: idx + 1,
        finishTimeMs: roundedTimeMs,
      };
    });
    this.gameState.results.set(results);

    const playerRow = results.find((r) => r.isPlayer);
    const playerKart = this.karts.find((k) => k.isPlayer);
    if (playerRow && playerKart) {
      const update = this.recordsService.recordRaceFinish(
        this.track.definition.id,
        playerRow.finishTimeMs,
        playerRow.rank,
        playerKart.carOption.id,
      );
      this.gameState.finishSummary.set({
        trackId: this.track.definition.id,
        totalTimeMs: playerRow.finishTimeMs,
        bestLapMs: this.bestLapThisRaceMs,
        isNewRaceRecord: update.isNewRaceRecord,
        isNewLapRecord: this.newLapRecordThisRace,
        isNewBestRank: update.isNewBestRank,
      });
    }
  }

  private showFeedback(text: string, color: string, durationSec: number): void {
    this.feedbackText = text;
    this.feedbackColor = color;
    this.feedbackTimer = durationSec;
  }

  private updateMenuCamera(camera: THREE.PerspectiveCamera, _dt: number): void {
    const startSample = this.track.getSampleAtT(0.985);
    const angle = this.totalTimeSec * 0.22;
    const radius = 38;
    const cx = startSample.point.x + Math.sin(angle) * radius;
    const cz = startSample.point.z + Math.cos(angle) * radius;
    camera.position.set(cx, startSample.point.y + 13.5 + Math.sin(angle * 2) * 1.5, cz);
    camera.lookAt(startSample.point.x, startSample.point.y + 2.2, startSample.point.z);
    if (Math.abs(camera.fov - 56) > 0.2) {
      camera.fov = 56;
      camera.updateProjectionMatrix();
    }
  }

  private updateChaseCamera(
    camera: THREE.PerspectiveCamera,
    player: KartEntity,
    dt: number,
    _scale: number,
  ): void {
    const forwardX = Math.sin(player.heading);
    const forwardZ = Math.cos(player.heading);
    const rightX = Math.cos(player.heading);
    const rightZ = -Math.sin(player.heading);

    const boosting = player.boostReserve > 0;
    const dist = boosting ? 11.4 : 10.2;
    const height = boosting ? 4.8 : 5.0;
    const driftSideOffset = player.isDrifting ? -player.driftDir * 1.65 : 0;

    this.desiredCamPos.set(
      player.position.x - forwardX * dist + rightX * driftSideOffset,
      player.position.y + height,
      player.position.z - forwardZ * dist + rightZ * driftSideOffset,
    );
    this.desiredCamLook.set(
      player.position.x + forwardX * 9.5,
      player.position.y + 1.85,
      player.position.z + forwardZ * 9.5,
    );

    if (!this.camInitialized) {
      this.camPos.copy(this.desiredCamPos);
      this.camLook.copy(this.desiredCamLook);
      this.camInitialized = true;
    } else {
      const followRate = Math.min(1, dt * 8.5);
      this.camPos.lerp(this.desiredCamPos, followRate);
      this.camLook.lerp(this.desiredCamLook, Math.min(1, dt * 11));
    }

    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);

    const targetFov = boosting ? 74 : 62 + (Math.max(0, player.speed) / KART_CONSTANTS.BASE_MAX_SPEED) * 4;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
      camera.updateProjectionMatrix();
    }
  }

  private updateVictoryCamera(camera: THREE.PerspectiveCamera, player: KartEntity, dt: number): void {
    const angle = this.totalTimeSec * 0.7;
    const radius = 14;
    this.desiredCamPos.set(
      player.position.x + Math.sin(angle) * radius,
      player.position.y + 5.8,
      player.position.z + Math.cos(angle) * radius,
    );
    this.camPos.lerp(this.desiredCamPos, Math.min(1, dt * 4));
    camera.position.copy(this.camPos);
    camera.lookAt(player.position.x, player.position.y + 1.8, player.position.z);
  }

  private pushHudThrottled(player: KartEntity, dt: number, isCountdown: boolean): void {
    this.hudUpdateAccum += dt;
    if (this.hudUpdateAccum < 0.04) return; // ~25Hz HUD updates
    this.hudUpdateAccum = 0;

    const minimapDots: HudMinimapDot[] = this.karts.map((k) => {
      const pt = this.track.worldToMinimap(k.position.x, k.position.z);
      return {
        id: k.id,
        x: pt.x,
        y: pt.y,
        color: k.colorHex,
        isPlayer: k.isPlayer,
      };
    });

    this.gameState.hud.set({
      speedKmh: Math.round(Math.abs(player.speed) * KART_CONSTANTS.SPEED_TO_KMH),
      maxSpeedKmh: Math.round(KART_CONSTANTS.BOOST_MAX_SPEED * KART_CONSTANTS.SPEED_TO_KMH),
      rank: player.rank,
      totalRacers: this.karts.length,
      lap: player.lap,
      totalLaps: this.totalLaps,
      elapsedMs: this.elapsedRaceMs,
      isDrifting: player.isDrifting,
      driftGauge: Math.max(0, Math.min(1, player.driftGauge)),
      driftZone: player.driftZone,
      driftCombo: player.driftCombo,
      boostReserve: player.boostReserve,
      startRevGauge: isCountdown ? this.startRevGauge : 0,
      feedbackText: this.feedbackText,
      feedbackColor: this.feedbackColor,
      goBanner: this.goBannerTimer > 0,
      finalLapBanner: this.finalLapBannerTimer > 0,
      isAirborne: !player.isGrounded,
      canTrick: player.canTrick && !player.trickDone,
      minimapDots,
      wrongWay: player.wrongWay,
    });
  }
}
