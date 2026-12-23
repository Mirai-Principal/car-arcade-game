import {
  CUSTOM_ELEMENTS_SCHEMA,
  Component,
  ElementRef,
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
import { TrackBuildResult, buildTrack } from '../track/track-builder';
import { TrackSpline } from '../track/track-spline';

extend(THREE);

@Component({
  selector: 'app-race-scene',
  standalone: true,
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <ngt-color attach="background" *args="['#56a8f5']" />
    <ngt-fog attach="fog" *args="['#93c5fd', 180, 560]" />

    <ngt-ambient-light [intensity]="0.62" />
    <ngt-hemisphere-light *args="['#bae6fd', '#15803d', 0.85]" />

    <ngt-directional-light
      #dirLight
      [position]="[90, 150, 70]"
      [intensity]="1.85"
      [castShadow]="true"
      (attached)="onDirLightAttached($event)"
    />

    <ngt-group #worldRoot (attached)="onWorldAttached($event)" />
  `,
})
export class RaceSceneComponent {
  private readonly worldRootRef = viewChild<ElementRef<THREE.Group>>('worldRoot');
  private readonly dirLightRef = viewChild<ElementRef<THREE.DirectionalLight>>('dirLight');
  private worldRoot: THREE.Object3D | null = null;
  private shadowConfigured = false;

  private readonly gameState = inject(GameStateService);
  private readonly inputService = inject(InputService);
  private readonly audioService = inject(AudioService);
  private readonly assetLoader = inject(AssetLoaderService);

  private readonly track = new TrackSpline();
  private trackBuild: TrackBuildResult | null = null;

  private karts: KartEntity[] = [];
  private aiDrivers = new Map<string, AiDriver>();
  private victoryAi = new AiDriver(0);

  private initialized = false;
  private elapsedRaceMs = 0;
  private totalTimeSec = 0;
  private countdownTimer = 0;
  private lastCountdownShown = 4;
  private startRevGauge = 0;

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

  private readonly totalLaps = 3;
  private builtForCarId = '';
  private lastResetNonce = -1;

  constructor() {
    this.inputService.setPauseHandler(() => this.gameState.togglePause());

    // Push static minimap data once
    const minimap = this.track.getMinimapData();
    this.gameState.minimapPath.set(minimap.path);
    this.gameState.minimapStart.set(minimap.start);

    // Initialize track & racers once worldRoot exists
    effect(() => {
      const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
      if (!this.initialized && root) {
        this.initialized = true;
        this.worldRoot = root;
        this.setupWorld(root);
      }
    });

    // Rebuild racers if player changes selected car while on menu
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
      if (!this.initialized) {
        const root = this.worldRoot ?? this.worldRootRef()?.nativeElement ?? scene;
        this.worldRoot = root;
        this.initialized = true;
        this.setupWorld(root);
      }

      if (!this.shadowConfigured) {
        const dirLight = this.dirLightRef()?.nativeElement;
        if (dirLight) {
          this.configureDirLightShadow(dirLight);
        }
      }

      const selectedId = this.gameState.selectedCarId();
      if (selectedId !== this.builtForCarId) {
        this.rebuildRacers(selectedId);
      }

      const phase = this.gameState.phase();
      const nonce = this.gameState.raceNonce();
      if (nonce !== this.lastResetNonce && (phase === 'countdown' || phase === 'racing')) {
        this.lastResetNonce = nonce;
        this.resetRaceState();
      }

      const dt = Math.min(0.05, Math.max(0.001, delta));
      this.totalTimeSec += dt;
      this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

      // Animate boost pad scrolling chevrons
      if (this.trackBuild) {
        for (const mat of this.trackBuild.boostPadMaterials) {
          if (mat.map) {
            mat.map.offset.y = -(this.totalTimeSec * 2.1) % 1;
          }
          mat.emissiveIntensity = 1.2 + Math.sin(this.totalTimeSec * 8) * 0.35;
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

  onDirLightAttached(event: { node: THREE.DirectionalLight }): void {
    if (event?.node) {
      this.configureDirLightShadow(event.node);
    }
  }

  onWorldAttached(event: { node: THREE.Group }): void {
    if (!event?.node) return;
    this.worldRoot = event.node;
    if (!this.initialized) {
      this.initialized = true;
      this.setupWorld(event.node);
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

    this.trackBuild = buildTrack(this.track, this.assetLoader);
    root.add(this.trackBuild.group);

    this.trackBuild.propsPromise.then(() => {
      this.gameState.assetsLoaded.set(true);
    });

    this.rebuildRacers(this.gameState.selectedCarId());
  }

  private rebuildRacers(selectedCarId: string): void {
    const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
    if (!root) return;
    // Remove previous karts
    for (const k of this.karts) {
      root.remove(k.rootGroup);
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
        kart.setModel(model);
      });
    });

    this.updateRankings();
    this.camInitialized = false;
  }

  private resetRaceState(): void {
    const root = this.worldRoot ?? this.worldRootRef()?.nativeElement;
    if (!root) return;
    if (this.builtForCarId !== this.gameState.selectedCarId()) {
      this.rebuildRacers(this.gameState.selectedCarId());
    }

    const player = this.karts.find((k) => k.isPlayer);
    const ais = this.karts.filter((k) => !k.isPlayer);
    ais.forEach((k, i) => k.placeOnGrid(this.track, i));
    player?.placeOnGrid(this.track, 5);

    this.elapsedRaceMs = 0;
    this.countdownTimer = 3.6;
    this.lastCountdownShown = 4;
    this.startRevGauge = 0;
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
        // Check Start Boost sweet spot!
        if (this.startRevGauge >= 0.55 && this.startRevGauge <= 0.9) {
          player.grantBoost(1.5, KART_CONSTANTS.BOOST_MAX_SPEED);
          this.showFeedback('BOOST START!', '#4ade80', 1.5);
          this.audioService.playCtrBoost(2, true);
        } else if (this.startRevGauge > 0.92) {
          this.showFeedback('OVERREV!', '#f87171', 1.0);
        }
        this.gameState.phase.set('racing');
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
      onLapChange: (_lap, isFinal) => {
        this.audioService.playLapComplete(isFinal);
        if (isFinal) {
          this.finalLapBannerTimer = 2.6;
          this.showFeedback('FINAL LAP!', '#fde047', 2.2);
        } else {
          this.showFeedback(`LAP ${_lap}/${this.totalLaps}`, '#38bdf8', 1.5);
        }
      },
      onFinish: () => {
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
    const results: RaceResult[] = sorted.map((k, idx) => {
      // Estimate finish time for AI karts still on track
      let timeMs = k.finishTimeMs;
      if (!k.finished) {
        const remainingLaps = Math.max(0.02, this.totalLaps - (k.lap - 1 + k.t));
        const estimatedMsPerLap = Math.max(22000, this.elapsedRaceMs / this.totalLaps);
        timeMs = this.elapsedRaceMs + remainingLaps * estimatedMsPerLap * 0.92;
      }
      return {
        id: k.id,
        name: k.name,
        colorHex: k.colorHex,
        isPlayer: k.isPlayer,
        rank: idx + 1,
        finishTimeMs: Math.round(timeMs),
      };
    });
    this.gameState.results.set(results);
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
      finalLapBanner: this.finalLapBannerTimer > 0,
      isAirborne: !player.isGrounded,
      canTrick: player.canTrick && !player.trickDone,
      minimapDots,
      wrongWay: player.wrongWay,
    });
  }
}
