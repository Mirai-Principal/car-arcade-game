import * as THREE from 'three';
import { CarOption, DriftZone, FrameInput } from '../models/game.models';
import { TrackSpline } from '../track/track-spline';

export const KART_CONSTANTS = {
  BASE_MAX_SPEED: 56, // ~180 km/h display
  BOOST_MAX_SPEED: 76, // ~245 km/h display
  OFFROAD_MAX_SPEED: 30,
  MAX_REVERSE_SPEED: -18,
  ACCEL: 38,
  BRAKE_DECEL: 58,
  COAST_DECEL: 15,
  GRAVITY: 38,
  HOP_VY: 11.0,
  TURN_RATE: 2.15,
  DRIFT_BASE_TURN: 1.32,
  DRIFT_MOD_TURN: 0.96,
  DRIFT_CHARGE_TIME: 1.08, // seconds to fill 0..1
  DRIFT_GOOD_START: 0.58,
  DRIFT_PERFECT_START: 0.83,
  DRIFT_PERFECT_END: 0.98,
  BOOST_RESERVE_MAX: 4.5,
  COLLISION_RADIUS: 1.65,
  SPEED_TO_KMH: 3.22,
};

export interface KartCallbacks {
  onHop?: () => void;
  onCtrBoost?: (combo: number, perfect: boolean) => void;
  onTrickBoost?: () => void;
  onBoostPad?: () => void;
  onLapChange?: (lap: number, isFinal: boolean) => void;
  onFinish?: (kart: KartEntity) => void;
  onFeedback?: (text: string, color: string) => void;
}

export class KartEntity {
  readonly id: string;
  readonly name: string;
  readonly colorHex: string;
  readonly isPlayer: boolean;
  readonly carOption: CarOption;

  // Scene hierarchy
  readonly rootGroup = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly modelContainer = new THREE.Group();
  readonly flameGroup = new THREE.Group();
  readonly leftFlame: THREE.Mesh;
  readonly rightFlame: THREE.Mesh;
  readonly sparkGroup = new THREE.Group();
  readonly leftSpark: THREE.Mesh;
  readonly rightSpark: THREE.Mesh;

  // Physics state
  position = new THREE.Vector3();
  heading = 0; // radians, 0 faces +Z, +left, -right
  speed = 0;
  verticalVelocity = 0;
  isGrounded = true;

  // Visual smoothing
  visualDriftYaw = 0;
  visualRoll = 0;
  visualPitch = 0;
  trickSpinAngle = 0;

  // CTR Drift state
  isDrifting = false;
  driftDir = 0; // +1 left, -1 right
  driftGauge = 0; // 0..1
  driftZone: DriftZone = 'none';
  driftCombo = 0; // 0..3
  missedFlashTimer = 0;
  boostReserve = 0; // seconds remaining

  // Ramp & Trick state
  canTrick = false;
  trickDone = false;
  pendingTrickBoost = false;
  boostPadCooldown = 0;
  rampLaunchCooldown = 0;
  stallTimer = 0;

  // Race progress
  sampleIndex = 0;
  t = 0;
  lap = 1;
  highestSector = 0;
  totalProgress = 0; // continuous score for ranking
  rank = 1;
  finished = false;
  finishTimeMs = 0;
  wrongWay = false;

  // Derived per-car stat multipliers
  private readonly statTopSpeedBonus: number;
  private readonly statAccelBonus: number;
  private readonly statDriftChargeBonus: number;

  constructor(car: CarOption, isPlayer: boolean, idOverride?: string, nameOverride?: string) {
    this.carOption = car;
    this.id = idOverride ?? car.id;
    this.name = nameOverride ?? car.name;
    this.colorHex = car.colorHex;
    this.isPlayer = isPlayer;

    this.statTopSpeedBonus = (car.topSpeedStat - 8) * 1.1;
    this.statAccelBonus = (car.accelStat - 8) * 1.8;
    this.statDriftChargeBonus = 1 + (car.driftStat - 8) * 0.045;

    // Build visual hierarchy
    this.rootGroup.add(this.bodyGroup);
    this.bodyGroup.add(this.modelContainer);

    // Exhaust boost flames
    const flameGeom = new THREE.ConeGeometry(0.28, 1.5, 8);
    flameGeom.rotateX(-Math.PI * 0.5);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    this.leftFlame = new THREE.Mesh(flameGeom, flameMat);
    this.leftFlame.position.set(-0.52, 0.5, -2.25);
    this.rightFlame = new THREE.Mesh(flameGeom, flameMat.clone());
    this.rightFlame.position.set(0.52, 0.5, -2.25);
    this.flameGroup.add(this.leftFlame, this.rightFlame);
    this.flameGroup.visible = false;
    this.bodyGroup.add(this.flameGroup);

    // Drift tire sparks
    const sparkGeom = new THREE.OctahedronGeometry(0.28, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.leftSpark = new THREE.Mesh(sparkGeom, sparkMat);
    this.leftSpark.position.set(-0.95, 0.25, -1.35);
    this.rightSpark = new THREE.Mesh(sparkGeom, sparkMat.clone());
    this.rightSpark.position.set(0.95, 0.25, -1.35);
    this.sparkGroup.add(this.leftSpark, this.rightSpark);
    this.sparkGroup.visible = false;
    this.bodyGroup.add(this.sparkGroup);
  }

  setModel(model: THREE.Group): void {
    this.disposeModelContainer();
    this.modelContainer.add(model);
  }

  private disposeModelContainer(): void {
    this.modelContainer.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      if (mesh.geometry?.userData?.['disposeGeometry']) {
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mat of mats) {
        if (mat.userData?.['disposeMaterial']) {
          mat.dispose();
        }
      }
    });
    this.modelContainer.clear();
  }

  dispose(): void {
    this.disposeModelContainer();
    this.leftFlame.geometry.dispose();
    (this.leftFlame.material as THREE.Material).dispose();
    (this.rightFlame.material as THREE.Material).dispose();
    this.leftSpark.geometry.dispose();
    (this.leftSpark.material as THREE.Material).dispose();
    (this.rightSpark.material as THREE.Material).dispose();
  }

  placeOnGrid(track: TrackSpline, gridSlot: number): void {
    // Place karts slightly behind start line (t=0) in a 2x3 staggered grid
    const row = Math.floor(gridSlot / 2);
    const col = gridSlot % 2 === 0 ? -1 : 1;

    const backDistance = 12 + row * 9.5;
    const tOffset = backDistance / track.totalLength;
    const startT = (1 - tOffset) % 1;
    const sample = track.getSampleAtT(startT);
    const lateral = col * 4.4;

    this.position.set(
      sample.point.x + sample.right.x * lateral,
      sample.point.y + 0.08,
      sample.point.z + sample.right.z * lateral,
    );
    this.heading = Math.atan2(sample.tangent.x, sample.tangent.z);
    this.speed = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;

    this.visualDriftYaw = 0;
    this.visualRoll = 0;
    this.visualPitch = 0;
    this.trickSpinAngle = 0;

    this.isDrifting = false;
    this.driftDir = 0;
    this.driftGauge = 0;
    this.driftZone = 'none';
    this.driftCombo = 0;
    this.missedFlashTimer = 0;
    this.boostReserve = 0;

    this.canTrick = false;
    this.trickDone = false;
    this.pendingTrickBoost = false;
    this.boostPadCooldown = 0;
    this.rampLaunchCooldown = 0;
    this.stallTimer = 0;

    this.t = startT;
    this.sampleIndex = Math.floor(startT * track.sampleCount) % track.sampleCount;
    this.lap = 1;
    this.highestSector = 0;
    this.totalProgress = -tOffset; // negative just behind line until crossing
    this.finished = false;
    this.finishTimeMs = 0;
    this.wrongWay = false;

    this.syncVisualTransform(0);
  }

  grantBoost(durationSec: number, kickSpeed: number): void {
    this.boostReserve = Math.min(KART_CONSTANTS.BOOST_RESERVE_MAX, this.boostReserve + durationSec);
    this.speed = Math.max(this.speed, kickSpeed);
  }

  applyStall(durationSec: number): void {
    this.stallTimer = Math.max(this.stallTimer, durationSec);
    this.boostReserve = 0;
    this.speed = Math.min(this.speed, 8);
  }

  resetToTrack(track: TrackSpline): void {
    const s = track.samples[this.sampleIndex];
    this.position.set(s.point.x, s.point.y + 0.5, s.point.z);
    this.heading = Math.atan2(s.tangent.x, s.tangent.z);
    this.speed = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.isDrifting = false;
    this.driftDir = 0;
    this.driftGauge = 0;
    this.driftCombo = 0;
    this.driftZone = 'none';
    this.canTrick = false;
    this.trickDone = false;
    this.pendingTrickBoost = false;
    this.trickSpinAngle = 0;
    this.visualDriftYaw = 0;
    this.visualRoll = 0;
    this.visualPitch = 0;
    this.stallTimer = 0;
    this.wrongWay = false;
    this.syncVisualTransform(0);
  }

  step(
    input: FrameInput,
    dt: number,
    track: TrackSpline,
    totalLaps: number,
    elapsedMs: number,
    speedMultiplier = 1,
    cb?: KartCallbacks,
  ): void {
    if (input.resetPressed && this.isPlayer) {
      this.resetToTrack(track);
      return;
    }

    this.boostPadCooldown = Math.max(0, this.boostPadCooldown - dt);
    this.rampLaunchCooldown = Math.max(0, this.rampLaunchCooldown - dt);
    this.stallTimer = Math.max(0, this.stallTimer - dt);
    if (this.missedFlashTimer > 0) {
      this.missedFlashTimer = Math.max(0, this.missedFlashTimer - dt);
      if (this.missedFlashTimer === 0 && this.driftZone === 'missed') {
        this.driftZone = 'charging';
      }
    }

    // Track projection
    const proj = track.projectPoint(this.position, this.sampleIndex);
    this.sampleIndex = proj.sampleIndex;

    // Determine active max speed
    const isStalled = this.stallTimer > 0;
    const isBoosting = !isStalled && this.boostReserve > 0;
    if (isBoosting) {
      this.boostReserve = Math.max(0, this.boostReserve - dt);
    }

    const baseMax = (KART_CONSTANTS.BASE_MAX_SPEED + this.statTopSpeedBonus) * speedMultiplier;
    const boostMax = (KART_CONSTANTS.BOOST_MAX_SPEED + this.statTopSpeedBonus * 0.6) * speedMultiplier;
    let targetMax = baseMax;
    if (isStalled) {
      targetMax = 12;
    } else if (isBoosting) {
      targetMax = boostMax;
    } else if (proj.offRoad && this.isGrounded) {
      targetMax = KART_CONSTANTS.OFFROAD_MAX_SPEED;
    }

    // Acceleration / Braking
    if (input.throttle > 0.05) {
      const stallFactor = isStalled ? 0.35 : 1;
      const accel = (KART_CONSTANTS.ACCEL + this.statAccelBonus + (isBoosting ? 24 : 0)) * input.throttle * stallFactor;
      if (this.speed < targetMax) {
        this.speed = Math.min(targetMax, this.speed + accel * dt);
      } else {
        this.speed = Math.max(targetMax, this.speed - 14 * dt);
      }
    } else if (input.brake > 0.05) {
      if (this.speed > 0.5) {
        this.speed = Math.max(0, this.speed - KART_CONSTANTS.BRAKE_DECEL * input.brake * dt);
      } else {
        this.speed = Math.max(KART_CONSTANTS.MAX_REVERSE_SPEED, this.speed - 22 * input.brake * dt);
      }
    } else {
      const decel = proj.offRoad ? KART_CONSTANTS.COAST_DECEL * 1.9 : KART_CONSTANTS.COAST_DECEL;
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - decel * dt);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + decel * dt);
      }
    }

    // Hop & Air Trick
    if (input.hopPressed) {
      if (this.isGrounded) {
        this.verticalVelocity = KART_CONSTANTS.HOP_VY;
        this.isGrounded = false;
        this.canTrick = false;
        this.trickDone = false;
        cb?.onHop?.();
      } else if (this.canTrick && !this.trickDone) {
        this.trickDone = true;
        this.pendingTrickBoost = true;
        this.trickSpinAngle = 0.01;
        cb?.onFeedback?.('¡TRUCO!', '#38bdf8');
      }
    }

    // CTR Drift start/maintain/end
    if (this.isGrounded && input.driftHeld && !this.isDrifting && this.speed > 18 && Math.abs(input.steer) > 0.14) {
      this.isDrifting = true;
      this.driftDir = input.steer > 0 ? 1 : -1;
      this.driftGauge = 0;
      this.driftCombo = 0;
      this.driftZone = 'charging';
    }

    if (this.isDrifting) {
      if (!input.driftHeld || this.speed < 14) {
        this.isDrifting = false;
        this.driftDir = 0;
        this.driftGauge = 0;
        this.driftCombo = 0;
        this.driftZone = 'none';
      } else if (this.driftCombo < 3) {
        const chargeRate = (dt / KART_CONSTANTS.DRIFT_CHARGE_TIME) * this.statDriftChargeBonus;
        this.driftGauge = Math.min(1.05, this.driftGauge + chargeRate);

        if (this.missedFlashTimer <= 0) {
          if (this.driftGauge >= 1.0) {
            this.driftGauge = 0;
            this.driftZone = 'missed';
            this.missedFlashTimer = 0.28;
            cb?.onFeedback?.('¡FALLO!', '#f87171');
          } else if (this.driftGauge >= KART_CONSTANTS.DRIFT_PERFECT_START) {
            this.driftZone = 'perfect';
          } else if (this.driftGauge >= KART_CONSTANTS.DRIFT_GOOD_START) {
            this.driftZone = 'good';
          } else {
            this.driftZone = 'charging';
          }
        }

        // CTR Timed Boost Button (Shift)
        if (input.boostPressed) {
          if (this.driftZone === 'perfect') {
            this.driftCombo++;
            this.driftGauge = 0;
            this.driftZone = 'charging';
            this.grantBoost(1.45, baseMax + 18);
            cb?.onCtrBoost?.(this.driftCombo, true);
            cb?.onFeedback?.(`¡PERFECTO! x${this.driftCombo}`, '#4ade80');
          } else if (this.driftZone === 'good') {
            this.driftCombo++;
            this.driftGauge = 0;
            this.driftZone = 'charging';
            this.grantBoost(0.95, baseMax + 12);
            cb?.onCtrBoost?.(this.driftCombo, false);
            cb?.onFeedback?.(`¡BIEN! x${this.driftCombo}`, '#facc15');
          } else if (this.driftZone === 'charging') {
            this.driftGauge = 0;
            this.driftZone = 'missed';
            this.missedFlashTimer = 0.25;
            cb?.onFeedback?.('¡MUY PRONTO!', '#fb923c');
          }
        }
      } else {
        // Max x3 chain achieved during this drift
        this.driftZone = 'none';
        this.driftGauge = 1;
      }
    }

    // Steering
    const speedSteerScale = Math.min(1, Math.abs(this.speed) / 14);
    const reverseSign = this.speed < -0.5 ? -1 : 1;
    if (this.isDrifting) {
      const turnRate = this.driftDir * KART_CONSTANTS.DRIFT_BASE_TURN + input.steer * KART_CONSTANTS.DRIFT_MOD_TURN;
      this.heading += turnRate * dt;
    } else {
      this.heading += input.steer * KART_CONSTANTS.TURN_RATE * speedSteerScale * reverseSign * dt;
    }

    // Horizontal motion
    const forwardX = Math.sin(this.heading);
    const forwardZ = Math.cos(this.heading);
    this.position.x += forwardX * this.speed * dt;
    this.position.z += forwardZ * this.speed * dt;

    // Wall collision clamping against ±wallOffset
    const afterProj = track.projectPoint(this.position, this.sampleIndex);
    const maxLat = track.wallOffset - 1.5;
    if (Math.abs(afterProj.lateralOffset) > maxLat) {
      const sign = afterProj.lateralOffset >= 0 ? 1 : -1;
      const push = Math.abs(afterProj.lateralOffset) - maxLat;
      this.position.x -= afterProj.right.x * sign * push;
      this.position.z -= afterProj.right.z * sign * push;
      // Smooth arcade wall-scrape friction (frame-rate independent) instead of hard stop
      this.speed *= Math.max(0.75, 1 - 0.9 * dt);
    }

    // Ground height including ramp slope
    const groundY = afterProj.roadY + 0.08 + afterProj.rampHeight;

    // Ramp launch at lip
    if (
      afterProj.onRampLip &&
      this.rampLaunchCooldown <= 0 &&
      this.speed > 20 &&
      this.isGrounded
    ) {
      this.verticalVelocity = afterProj.rampLaunchVy * Math.min(1.15, this.speed / 44);
      this.isGrounded = false;
      this.canTrick = true;
      this.trickDone = false;
      this.rampLaunchCooldown = 0.55;
      cb?.onHop?.();
    }

    // Vertical gravity & landing
    if (!this.isGrounded || this.position.y > groundY + 0.08) {
      this.verticalVelocity -= KART_CONSTANTS.GRAVITY * dt;
      this.position.y += this.verticalVelocity * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.verticalVelocity = 0;
        this.isGrounded = true;
        if (this.pendingTrickBoost) {
          this.pendingTrickBoost = false;
          this.grantBoost(1.35, boostMax);
          cb?.onTrickBoost?.();
          cb?.onFeedback?.('¡TURBO TRUCO!', '#38bdf8');
        }
        this.canTrick = false;
        this.trickDone = false;
        this.trickSpinAngle = 0;
      }
    } else {
      this.position.y = groundY;
      this.verticalVelocity = 0;
      this.isGrounded = true;
    }

    // Boost Pad trigger
    if (afterProj.onBoostPad && this.boostPadCooldown <= 0 && this.isGrounded) {
      this.boostPadCooldown = 0.65;
      this.grantBoost(1.25, boostMax);
      cb?.onBoostPad?.();
      cb?.onFeedback?.('¡TURBO PAD!', '#22d3ee');
    }

    // Wrong way detection
    const dotFwd = forwardX * afterProj.tangent.x + forwardZ * afterProj.tangent.z;
    this.wrongWay = this.speed > 6 && dotFwd < -0.35;

    // Lap & Checkpoint tracking (4 sectors: 0..0.25, 0.25..0.5, 0.5..0.75, 0.75..1.0)
    const prevT = this.t;
    this.t = afterProj.t;
    const sector = Math.floor(this.t * 4);
    if (sector === this.highestSector + 1) {
      this.highestSector = sector;
    } else if (sector === 0 && this.highestSector === 3 && prevT > 0.7) {
      this.highestSector = 0;
      if (!this.finished) {
        if (this.lap >= totalLaps) {
          this.finished = true;
          this.finishTimeMs = elapsedMs;
          cb?.onFinish?.(this);
        } else {
          this.lap++;
          cb?.onLapChange?.(this.lap, this.lap === totalLaps);
        }
      }
    }

    // Continuous progress score for accurate rankings
    let normalizedT = this.t;
    // Handle sitting just behind start line on lap 1 before crossing
    if (this.lap === 1 && this.highestSector === 0 && this.t > 0.85) {
      normalizedT = this.t - 1;
    }
    this.totalProgress = (this.lap - 1) + normalizedT + (this.finished ? 100 - this.finishTimeMs * 0.000001 : 0);

    // Visual animations
    const targetDriftYaw = this.isDrifting ? this.driftDir * 0.42 : 0;
    this.visualDriftYaw += (targetDriftYaw - this.visualDriftYaw) * Math.min(1, dt * 11);

    const targetRoll = this.isDrifting
      ? -this.driftDir * 0.09
      : -input.steer * 0.06 * speedSteerScale;
    this.visualRoll += (targetRoll - this.visualRoll) * Math.min(1, dt * 10);

    const targetPitch = this.isGrounded
      ? (isBoosting ? -0.045 : 0)
      : Math.max(-0.35, Math.min(0.35, -this.verticalVelocity * 0.018));
    this.visualPitch += (targetPitch - this.visualPitch) * Math.min(1, dt * 9);

    if (this.trickDone && !this.isGrounded && this.trickSpinAngle > 0 && this.trickSpinAngle < Math.PI * 2) {
      this.trickSpinAngle = Math.min(Math.PI * 2, this.trickSpinAngle + dt * 11.5);
    }

    this.syncVisualTransform(dt);
  }

  syncVisualTransform(dt: number): void {
    this.rootGroup.position.copy(this.position);
    this.rootGroup.rotation.y = this.heading;

    this.bodyGroup.rotation.order = 'YXZ';
    this.bodyGroup.rotation.y = this.visualDriftYaw + this.trickSpinAngle;
    this.bodyGroup.rotation.z = this.visualRoll;
    this.bodyGroup.rotation.x = this.visualPitch;

    // Update exhaust flame visuals
    const boosting = this.boostReserve > 0;
    this.flameGroup.visible = boosting;
    if (boosting) {
      const pulse = 0.85 + Math.sin(performance.now() * 0.045) * 0.25;
      this.flameGroup.scale.set(1, 1, pulse * (1 + this.driftCombo * 0.16));
      const color = this.driftCombo >= 3 ? 0xc084fc : this.driftCombo >= 2 ? 0xf97316 : 0x38bdf8;
      (this.leftFlame.material as THREE.MeshBasicMaterial).color.setHex(color);
      (this.rightFlame.material as THREE.MeshBasicMaterial).color.setHex(color);
    }

    // Update drift tire spark visuals
    this.sparkGroup.visible = this.isDrifting && this.isGrounded;
    if (this.sparkGroup.visible) {
      const sparkColor =
        this.driftZone === 'perfect'
          ? 0x4ade80
          : this.driftZone === 'good'
            ? 0xfacc15
            : this.driftZone === 'missed'
              ? 0xf87171
              : 0x38bdf8;
      (this.leftSpark.material as THREE.MeshBasicMaterial).color.setHex(sparkColor);
      (this.rightSpark.material as THREE.MeshBasicMaterial).color.setHex(sparkColor);
      const s = (this.driftZone === 'perfect' ? 1.4 : this.driftZone === 'good' ? 1.15 : 0.75) * (0.8 + Math.random() * 0.5);
      this.leftSpark.scale.setScalar(s);
      this.rightSpark.scale.setScalar(s);
      this.leftSpark.rotation.y += dt * 15;
      this.rightSpark.rotation.y -= dt * 15;
    }
  }
}
