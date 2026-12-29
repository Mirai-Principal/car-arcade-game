import { Injectable, signal } from '@angular/core';

export interface TrackRecord {
  bestRaceMs: number | null;
  bestRaceCarId: string | null;
  bestLapMs: number | null;
  bestLapCarId: string | null;
  bestRank: number | null;
  racesCompleted: number;
}

export interface RaceRecordUpdate {
  isNewRaceRecord: boolean;
  isNewBestRank: boolean;
}

const STORAGE_KEY = 'turbo-drift-gp:records:v1';

export function createEmptyRecord(): TrackRecord {
  return {
    bestRaceMs: null,
    bestRaceCarId: null,
    bestLapMs: null,
    bestLapCarId: null,
    bestRank: null,
    racesCompleted: 0,
  };
}

@Injectable({ providedIn: 'root' })
export class RecordsService {
  readonly records = signal<Record<string, TrackRecord>>(this.loadFromStorage());

  getRecord(trackId: string): TrackRecord {
    return this.records()[trackId] ?? createEmptyRecord();
  }

  recordLap(trackId: string, lapMs: number, carId: string): boolean {
    if (!Number.isFinite(lapMs) || lapMs <= 0) return false;
    const rounded = Math.round(lapMs);
    const current = this.getRecord(trackId);
    const isNewLapRecord = current.bestLapMs === null || rounded < current.bestLapMs;

    if (isNewLapRecord) {
      this.saveRecord(trackId, {
        ...current,
        bestLapMs: rounded,
        bestLapCarId: carId,
      });
    }
    return isNewLapRecord;
  }

  recordRaceFinish(trackId: string, totalMs: number, rank: number, carId: string): RaceRecordUpdate {
    const rounded = Math.round(Math.max(1, totalMs));
    const current = this.getRecord(trackId);

    const isNewRaceRecord = current.bestRaceMs === null || rounded < current.bestRaceMs;
    const isNewBestRank = current.bestRank === null || rank < current.bestRank;

    this.saveRecord(trackId, {
      ...current,
      bestRaceMs: isNewRaceRecord ? rounded : current.bestRaceMs,
      bestRaceCarId: isNewRaceRecord ? carId : current.bestRaceCarId,
      bestRank: isNewBestRank ? rank : current.bestRank,
      racesCompleted: current.racesCompleted + 1,
    });

    return { isNewRaceRecord, isNewBestRank };
  }

  clearRecords(): void {
    this.records.set({});
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  private saveRecord(trackId: string, record: TrackRecord): void {
    const next = {
      ...this.records(),
      [trackId]: record,
    };
    this.records.set(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  private loadFromStorage(): Record<string, TrackRecord> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

      const cleaned: Record<string, TrackRecord> = {};
      for (const [trackId, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue;
        const v = value as Partial<TrackRecord>;
        cleaned[trackId] = {
          bestRaceMs: typeof v.bestRaceMs === 'number' && v.bestRaceMs > 0 ? Math.round(v.bestRaceMs) : null,
          bestRaceCarId: typeof v.bestRaceCarId === 'string' ? v.bestRaceCarId : null,
          bestLapMs: typeof v.bestLapMs === 'number' && v.bestLapMs > 0 ? Math.round(v.bestLapMs) : null,
          bestLapCarId: typeof v.bestLapCarId === 'string' ? v.bestLapCarId : null,
          bestRank: typeof v.bestRank === 'number' && v.bestRank >= 1 ? Math.round(v.bestRank) : null,
          racesCompleted: typeof v.racesCompleted === 'number' && v.racesCompleted >= 0 ? Math.round(v.racesCompleted) : 0,
        };
      }
      return cleaned;
    } catch {
      return {};
    }
  }
}
