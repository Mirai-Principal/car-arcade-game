import { Component, computed, inject } from '@angular/core';
import { NgtCanvas } from 'angular-three/dom';
import { SELECTABLE_CARS } from './game/models/game.models';
import { RaceSceneComponent } from './game/scene/race-scene.component';
import { AudioService } from './game/services/audio.service';
import { GameStateService } from './game/services/game-state.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NgtCanvas, RaceSceneComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly gameState = inject(GameStateService);
  private readonly audioService = inject(AudioService);

  readonly cars = SELECTABLE_CARS;

  readonly formattedTime = computed(() => this.formatMs(this.gameState.hud().elapsedMs));
  readonly rankSuffix = computed(() => this.getOrdinal(this.gameState.hud().rank));
  readonly speedPercent = computed(() => {
    const h = this.gameState.hud();
    return Math.min(100, (h.speedKmh / Math.max(1, h.maxSpeedKmh)) * 100);
  });
  readonly reservePercent = computed(() => Math.min(100, (this.gameState.hud().boostReserve / 4.5) * 100));
  readonly isInBoostZone = computed(() => {
    const z = this.gameState.hud().driftZone;
    return z === 'good' || z === 'perfect';
  });
  readonly playerResult = computed(() => this.gameState.results().find((r) => r.isPlayer));

  selectCar(id: string): void {
    this.audioService.unlock();
    this.gameState.selectCar(id);
  }

  startRace(): void {
    this.audioService.unlock();
    this.gameState.startRace();
  }

  restartRace(): void {
    this.audioService.unlock();
    this.gameState.restartRace();
  }

  returnToMenu(): void {
    this.gameState.returnToMenu();
  }

  togglePause(): void {
    this.gameState.togglePause();
  }

  toggleMute(): void {
    this.audioService.unlock();
    this.gameState.toggleMute();
  }

  formatMs(ms: number): string {
    const totalCs = Math.floor(Math.max(0, ms) / 10);
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const sec = totalSec % 60;
    const min = Math.floor(totalSec / 60);
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}`;
  }

  getOrdinal(n: number): string {
    if (n === 1) return 'ST';
    if (n === 2) return 'ND';
    if (n === 3) return 'RD';
    return 'TH';
  }
}
