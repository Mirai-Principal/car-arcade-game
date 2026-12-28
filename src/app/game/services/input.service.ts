import { Injectable, OnDestroy } from '@angular/core';
import { FrameInput } from '../models/game.models';

@Injectable({ providedIn: 'root' })
export class InputService implements OnDestroy {
  private readonly keys = new Set<string>();
  private hopQueued = false;
  private boostQueued = false;
  private resetQueued = false;
  private pauseCallback: (() => void) | null = null;

  private prevGpHop = false;
  private prevGpBoost = false;
  private prevGpPause = false;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'Space') {
        this.hopQueued = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this.boostQueued = true;
      } else if (code === 'KeyR') {
        this.resetQueued = true;
      } else if (code === 'Escape' || code === 'KeyP') {
        this.pauseCallback?.();
      }
    }

    this.keys.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.hopQueued = false;
    this.boostQueued = false;
    this.resetQueued = false;
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  setPauseHandler(cb: (() => void) | null): void {
    this.pauseCallback = cb;
  }

  consumeFrameInput(): FrameInput {
    let throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    let brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;

    // Sign convention: +1 = left (+heading yaw in Three.js Y-up), -1 = right
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;

    let driftHeld = this.keys.has('Space');
    let hopPressed = this.hopQueued;
    let boostPressed = this.boostQueued;
    const resetPressed = this.resetQueued;

    this.hopQueued = false;
    this.boostQueued = false;
    this.resetQueued = false;

    // Merge Gamepad API if connected
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads.find((p): p is Gamepad => p !== null);
    if (gp) {
      const deadzone = 0.16;
      const lx = Math.abs(gp.axes[0] ?? 0) > deadzone ? gp.axes[0] : 0;
      if (lx !== 0) {
        steer = Math.max(-1, Math.min(1, -lx));
      } else {
        if (gp.buttons[14]?.pressed) steer = 1; // D-pad Left
        if (gp.buttons[15]?.pressed) steer = -1; // D-pad Right
      }

      const r2 = gp.buttons[7]?.value ?? 0;
      const l2 = gp.buttons[6]?.value ?? 0;
      if (gp.buttons[0]?.pressed || r2 > 0.1) {
        throttle = Math.max(throttle, gp.buttons[0]?.pressed ? 1 : r2);
      }
      if (gp.buttons[1]?.pressed || l2 > 0.1) {
        brake = Math.max(brake, gp.buttons[1]?.pressed ? 1 : l2);
      }

      // L1 (4) / R1 (5) for CTR Hop-Drift & Boost; X/Square (2) also triggers boost
      const gpHop = !!(gp.buttons[5]?.pressed);
      const gpBoost = !!(gp.buttons[4]?.pressed || gp.buttons[2]?.pressed);
      const gpPause = !!(gp.buttons[9]?.pressed);

      if (gpHop) driftHeld = true;
      if (gpHop && !this.prevGpHop) hopPressed = true;
      if (gpBoost && !this.prevGpBoost) boostPressed = true;
      if (gpPause && !this.prevGpPause) this.pauseCallback?.();

      this.prevGpHop = gpHop;
      this.prevGpBoost = gpBoost;
      this.prevGpPause = gpPause;
    }

    return {
      throttle,
      brake,
      steer,
      driftHeld,
      hopPressed,
      boostPressed,
      resetPressed,
    };
  }

  ngOnDestroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
