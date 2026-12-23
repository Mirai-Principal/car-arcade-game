import { FrameInput } from '../models/game.models';
import { TrackSpline } from '../track/track-spline';

export interface AiKartState {
  id: string;
  positionX: number;
  positionZ: number;
  heading: number;
  speed: number;
  sampleIndex: number;
  totalProgress: number;
  isDrifting: boolean;
  driftGauge: number;
  driftZone: 'none' | 'charging' | 'good' | 'perfect' | 'missed';
  isGrounded: boolean;
  canTrick: boolean;
  trickDone: boolean;
}

export class AiDriver {
  private readonly baseLaneOffset: number;
  private readonly phaseOffset: number;
  private readonly skillFactor: number;
  private readonly driftThreshold: number;
  private wantsDrift = false;
  private boostCooldown = 0;

  constructor(index: number) {
    // Spread AI karts across different racing lines
    const lanes = [-5.5, 4.5, -2.5, 6.0, 0.5];
    this.baseLaneOffset = lanes[index % lanes.length];
    this.phaseOffset = index * 1.7;
    // Slight skill variation across pack
    this.skillFactor = 0.92 + (index % 5) * 0.025;
    this.driftThreshold = 0.024;
  }

  computeInput(
    ai: AiKartState,
    track: TrackSpline,
    playerProgress: number,
    timeSec: number,
    dt: number,
  ): { input: FrameInput; speedMultiplier: number } {
    this.boostCooldown = Math.max(0, this.boostCooldown - dt);

    const sampleCount = track.samples.length;
    const lookAheadSteps = 13;
    const targetIdx = (ai.sampleIndex + lookAheadSteps) % sampleCount;
    const targetSample = track.samples[targetIdx];

    const weave = Math.sin(timeSec * 0.65 + this.phaseOffset) * 2.2;
    const desiredOffset = Math.max(
      -track.halfRoad + 2.8,
      Math.min(track.halfRoad - 2.8, this.baseLaneOffset + weave),
    );

    const tx = targetSample.point.x + targetSample.right.x * desiredOffset;
    const tz = targetSample.point.z + targetSample.right.z * desiredOffset;

    const dx = tx - ai.positionX;
    const dz = tz - ai.positionZ;
    const desiredHeading = Math.atan2(dx, dz);

    let angleDiff = desiredHeading - ai.heading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    // Sign convention: +steer turns left (+heading), -steer turns right (-heading)
    const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));

    // Check upcoming curvature for AI drifting
    const midSample = track.samples[(ai.sampleIndex + 8) % sampleCount];
    const farSample = track.samples[(ai.sampleIndex + 16) % sampleCount];
    const upcomingCurve = Math.max(midSample.curvature, farSample.curvature);

    let hopPressed = false;
    let boostPressed = false;

    // Do a trick if airborne off a ramp
    if (!ai.isGrounded && ai.canTrick && !ai.trickDone && Math.random() < 0.15) {
      hopPressed = true;
    } else if (ai.speed > 26 && upcomingCurve > this.driftThreshold && Math.abs(angleDiff) > 0.18) {
      if (!this.wantsDrift && ai.isGrounded) {
        hopPressed = true;
      }
      this.wantsDrift = true;
    } else if (Math.abs(angleDiff) < 0.14 || upcomingCurve < this.driftThreshold * 0.65) {
      this.wantsDrift = false;
    }

    if (
      ai.isDrifting &&
      this.boostCooldown <= 0 &&
      (ai.driftZone === 'perfect' || (ai.driftZone === 'good' && Math.random() < 0.08))
    ) {
      boostPressed = true;
      this.boostCooldown = 0.35;
    }

    // Gentle rubber-banding around player progress so packs stay fun
    const progressDelta = playerProgress - ai.totalProgress;
    const rubberBand = Math.max(-0.08, Math.min(0.08, progressDelta * 0.45));
    const speedMultiplier = this.skillFactor + rubberBand;

    return {
      input: {
        throttle: 1,
        brake: 0,
        steer,
        driftHeld: this.wantsDrift,
        hopPressed,
        boostPressed,
        resetPressed: false,
      },
      speedMultiplier,
    };
  }
}
