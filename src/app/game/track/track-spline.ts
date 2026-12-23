import * as THREE from 'three';

export interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  t: number;
  distance: number;
  curvature: number;
}

export interface BoostPadDef {
  t: number;
  lateralOffset: number;
  length: number;
  width: number;
}

export interface RampDef {
  t: number;
  lateralOffset: number;
  length: number;
  width: number;
  height: number;
  launchVy: number;
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  lateralOffset: number;
  roadPoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  roadY: number;
  offRoad: boolean;
  onBoostPad: boolean;
  rampHeight: number;
  onRampLip: boolean;
  rampLaunchVy: number;
}

export class TrackSpline {
  readonly roadWidth = 24;
  readonly halfRoad = 12;
  readonly wallOffset = 17.5;
  readonly sampleCount = 420;
  readonly totalLength: number;

  readonly curve: THREE.CatmullRomCurve3;
  readonly samples: TrackSample[] = [];
  readonly boostPads: BoostPadDef[];
  readonly ramps: RampDef[];

  private minimapBounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };

  constructor() {
    // Circuit 1: "Emerald Bay Circuit" — Balanced CTR/Mario Circuit layout
    // Wide straight start/finish at y=0, long sweeping turns for x3 CTR drifts,
    // gentle hill crest with a jump ramp, back straight with boost pads, sweeping hairpin.
    const controlPoints = [
      new THREE.Vector3(0, 0, -55),
      new THREE.Vector3(0, 0, 20),
      new THREE.Vector3(0, 0, 88),
      new THREE.Vector3(24, 0.5, 148),
      new THREE.Vector3(88, 2.2, 168),
      new THREE.Vector3(148, 4.5, 134),
      new THREE.Vector3(172, 6.2, 66),
      new THREE.Vector3(162, 5.2, -12),
      new THREE.Vector3(132, 2.8, -82),
      new THREE.Vector3(114, 1.0, -142),
      new THREE.Vector3(64, 0, -172),
      new THREE.Vector3(16, 0, -142),
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.5);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    let accumulatedDist = 0;

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

      if (i > 0) {
        accumulatedDist += point.distanceTo(this.samples[i - 1].point);
      }

      this.samples.push({
        point,
        tangent,
        right,
        t,
        distance: accumulatedDist,
        curvature: 0,
      });
    }

    // Compute unsigned horizontal curvature for AI drift decisions
    for (let i = 0; i < this.sampleCount; i++) {
      const prev = this.samples[(i - 2 + this.sampleCount) % this.sampleCount].tangent;
      const next = this.samples[(i + 2) % this.sampleCount].tangent;
      const dot = Math.max(-1, Math.min(1, prev.x * next.x + prev.z * next.z));
      this.samples[i].curvature = Math.acos(dot) * 0.25;
    }

    // 3 Boost Pads placed strategically on straights and drift exits
    this.boostPads = [
      { t: 0.22, lateralOffset: -3.2, length: 10, width: 5.8 },
      { t: 0.58, lateralOffset: 3.0, length: 10, width: 5.8 },
      { t: 0.86, lateralOffset: 0.0, length: 10, width: 6.2 },
    ];

    // 1 Main Jump Ramp near the crest + 1 Secondary Shortcut/Bonus Ramp
    this.ramps = [
      { t: 0.36, lateralOffset: 0, length: 15, width: 11.5, height: 3.4, launchVy: 17.5 },
      { t: 0.72, lateralOffset: -3.8, length: 11, width: 7.5, height: 2.3, launchVy: 14.0 },
    ];

    // Compute minimap bounds
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of this.samples) {
      if (s.point.x < minX) minX = s.point.x;
      if (s.point.x > maxX) maxX = s.point.x;
      if (s.point.z < minZ) minZ = s.point.z;
      if (s.point.z > maxZ) maxZ = s.point.z;
    }
    this.minimapBounds = { minX, maxX, minZ, maxZ };
  }

  getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.samples[idx];
  }

  private signedTDelta(a: number, b: number): number {
    let d = a - b;
    if (d > 0.5) d -= 1;
    if (d < -0.5) d += 1;
    return d;
  }

  projectPoint(pos: THREE.Vector3, hintIndex?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < this.sampleCount) {
      const searchWindow = 28;
      for (let offset = -searchWindow; offset <= searchWindow; offset++) {
        const idx = (hintIndex + offset + this.sampleCount) % this.sampleCount;
        const p = this.samples[idx].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }

      // Fallback to global search if far away from local window
      if (bestDistSq > 55 * 55) {
        bestDistSq = Infinity;
        for (let i = 0; i < this.sampleCount; i++) {
          const p = this.samples[i].point;
          const dx = pos.x - p.x;
          const dz = pos.z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
      }
    } else {
      for (let i = 0; i < this.sampleCount; i++) {
        const p = this.samples[i].point;
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = this.samples[bestIdx];
    const relX = pos.x - s.point.x;
    const relZ = pos.z - s.point.z;
    const lateralOffset = relX * s.right.x + relZ * s.right.z;

    // Slight smooth longitudinal interpolation for road height
    const forwardProj = relX * s.tangent.x + relZ * s.tangent.z;
    const nextIdx = (bestIdx + (forwardProj >= 0 ? 1 : -1) + this.sampleCount) % this.sampleCount;
    const segLen = s.point.distanceTo(this.samples[nextIdx].point) || 1;
    const blend = Math.max(0, Math.min(1, Math.abs(forwardProj) / segLen));
    const roadY = s.point.y + (this.samples[nextIdx].point.y - s.point.y) * blend;

    const t = ((s.t + forwardProj / this.totalLength) % 1 + 1) % 1;
    const offRoad = Math.abs(lateralOffset) > this.halfRoad + 0.6;

    // Boost pad check
    let onBoostPad = false;
    for (const pad of this.boostPads) {
      const dtDist = Math.abs(this.signedTDelta(t, pad.t)) * this.totalLength;
      if (dtDist <= pad.length * 0.55 && Math.abs(lateralOffset - pad.lateralOffset) <= pad.width * 0.55) {
        onBoostPad = true;
        break;
      }
    }

    // Ramp check
    let rampHeight = 0;
    let onRampLip = false;
    let rampLaunchVy = 0;
    for (const ramp of this.ramps) {
      const dtDist = this.signedTDelta(t, ramp.t) * this.totalLength;
      if (
        dtDist >= -ramp.length * 0.5 &&
        dtDist <= ramp.length * 0.5 &&
        Math.abs(lateralOffset - ramp.lateralOffset) <= ramp.width * 0.52
      ) {
        const progress = (dtDist + ramp.length * 0.5) / ramp.length; // 0 at base, 1 at lip
        rampHeight = Math.max(rampHeight, progress * ramp.height);
        if (progress >= 0.78) {
          onRampLip = true;
          rampLaunchVy = ramp.launchVy;
        }
      }
    }

    return {
      sampleIndex: bestIdx,
      t,
      lateralOffset,
      roadPoint: s.point,
      tangent: s.tangent,
      right: s.right,
      roadY,
      offRoad,
      onBoostPad,
      rampHeight,
      onRampLip,
      rampLaunchVy,
    };
  }

  worldToMinimap(x: number, z: number): { x: number; y: number } {
    const pad = 12;
    const spanX = this.minimapBounds.maxX - this.minimapBounds.minX || 1;
    const spanZ = this.minimapBounds.maxZ - this.minimapBounds.minZ || 1;
    const span = Math.max(spanX, spanZ);
    const offsetX = (span - spanX) * 0.5;
    const offsetZ = (span - spanZ) * 0.5;

    const nx = ((x - this.minimapBounds.minX + offsetX) / span) * (100 - pad * 2) + pad;
    // Flip Z so track up matches forward direction nicely
    const ny = (1 - (z - this.minimapBounds.minZ + offsetZ) / span) * (100 - pad * 2) + pad;
    return { x: nx, y: ny };
  }

  getMinimapData(): { path: string; start: { x: number; y: number } } {
    const step = 4;
    const parts: string[] = [];
    for (let i = 0; i < this.sampleCount; i += step) {
      const p = this.samples[i].point;
      const m = this.worldToMinimap(p.x, p.z);
      parts.push(`${i === 0 ? 'M' : 'L'} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`);
    }
    parts.push('Z');
    const startSample = this.samples[0].point;
    return {
      path: parts.join(' '),
      start: this.worldToMinimap(startSample.x, startSample.z),
    };
  }
}
