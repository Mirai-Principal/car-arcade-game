import { Injectable, signal } from '@angular/core';
import {
  DEFAULT_HUD_STATE,
  GamePhase,
  HudState,
  RaceResult,
} from '../models/game.models';

@Injectable({ providedIn: 'root' })
export class GameStateService {
  readonly phase = signal<GamePhase>('menu');
  readonly selectedCarId = signal<string>('red');
  readonly countdownValue = signal<number>(3);
  readonly hud = signal<HudState>(DEFAULT_HUD_STATE);
  readonly minimapPath = signal<string>('');
  readonly minimapStart = signal<{ x: number; y: number }>({ x: 50, y: 50 });
  readonly results = signal<RaceResult[]>([]);
  readonly muted = signal<boolean>(false);
  readonly assetsLoaded = signal<boolean>(false);
  readonly raceNonce = signal<number>(0);

  selectCar(id: string): void {
    this.selectedCarId.set(id);
  }

  startRace(): void {
    this.results.set([]);
    this.countdownValue.set(3);
    this.hud.set({ ...DEFAULT_HUD_STATE });
    this.raceNonce.update((n) => n + 1);
    this.phase.set('countdown');
  }

  restartRace(): void {
    this.startRace();
  }

  returnToMenu(): void {
    this.phase.set('menu');
    this.results.set([]);
    this.hud.set({ ...DEFAULT_HUD_STATE });
  }

  togglePause(): void {
    const current = this.phase();
    if (current === 'racing') {
      this.phase.set('paused');
    } else if (current === 'paused') {
      this.phase.set('racing');
    }
  }

  toggleMute(): void {
    this.muted.update((m) => !m);
  }
}
