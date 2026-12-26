import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { getPendingSeason, yearOf } from '@/lib/seasons';

// Anno consultato, condiviso tra le pagine finché l'app resta aperta.
// null = anno in corso, così all'apertura si parte sempre da quello.
let selected: number | null = null;
const listeners = new Set<() => void>();

export function setSeasonYear(year: number): void {
  selected = year === new Date().getFullYear() ? null : year;
  listeners.forEach(l => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSeasonYear(): number {
  return useSyncExternalStore(subscribe, () => selected ?? new Date().getFullYear());
}

/** Primo e ultimo anno consultabili: dai dati più vecchi fino all'anno prossimo. */
export function useSeasonRange(): { min: number; max: number } {
  const currentYear = new Date().getFullYear();
  const min = useLiveQuery(async () => {
    const [plant, harvest, note] = await Promise.all([
      db.plants.orderBy('plantedDate').first(),
      db.harvests.orderBy('date').first(),
      db.notes.orderBy('date').first(),
    ]);
    const years = [yearOf(plant?.plantedDate), yearOf(harvest?.date), yearOf(note?.date)]
      .filter((y): y is number => y !== null);
    return Math.min(currentYear, ...years);
  }, [currentYear]);
  return { min: min ?? currentYear, max: currentYear + 1 };
}

/** Stagione che si può avviare ora, oppure null. */
export function usePendingSeason(): number | null {
  return useLiveQuery(async () => {
    const [plants, settings] = await Promise.all([db.plants.toArray(), db.settings.toArray()]);
    return getPendingSeason(plants, settings[0]?.seasonStarted);
  }) ?? null;
}
