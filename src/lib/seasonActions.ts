import { db, type GardenLayout, type Plant } from './db';
import {
  buildReplanted, copyLayoutToYear, endYearForConclusion, keepPlantsInCells, latestLayoutBefore, plantsToReview,
  type SeasonChoice,
} from './seasons';
import { scheduleDailyWateringSummary } from './notifications';

const EMPTY_GRID = { gridWidth: 6, gridHeight: 6, cells: [] };

/** Crea la planimetria dell'anno se manca. `copyPrevious` parte dall'ultima precedente. */
export async function createLayoutForYear(year: number, copyPrevious: boolean): Promise<void> {
  await db.transaction('rw', [db.gardenLayout, db.plants], async () => {
    const layouts = await db.gardenLayout.toArray();
    if (layouts.some(l => l.year === year)) return;
    const source = copyPrevious ? latestLayoutBefore(layouts, year) : undefined;
    const layout: Omit<GardenLayout, 'id'> = source
      ? copyLayoutToYear(source, year, await db.plants.toArray())
      : { ...EMPTY_GRID, year };
    await db.gardenLayout.add(layout);
  });
}

/** Apre la stagione applicando le scelte fatte pianta per pianta. Tutto o niente. */
export async function startSeason(target: number, choices: Map<number, SeasonChoice>): Promise<void> {
  await db.transaction('rw', [db.plants, db.gardenLayout, db.settings], async () => {
    const toReview = plantsToReview(await db.plants.toArray(), target);
    const closed = new Set<number>();
    const replanted: Omit<Plant, 'id'>[] = [];

    for (const plant of toReview) {
      const choice = choices.get(plant.id!) ?? 'continue';
      if (choice === 'continue') continue;
      closed.add(plant.id!);
      await db.plants.update(plant.id!, { status: 'uprooted', endYear: endYearForConclusion(plant, target) });
      if (choice === 'replant') replanted.push(buildReplanted(plant, target));
    }
    if (replanted.length) await db.plants.bulkAdd(replanted);

    const layouts = await db.gardenLayout.toArray();
    const existing = layouts.find(l => l.year === target);
    if (existing) {
      await db.gardenLayout.update(existing.id!, {
        cells: keepPlantsInCells(existing.cells ?? [], id => !closed.has(id)),
      });
    } else {
      const source = latestLayoutBefore(layouts, target);
      if (source) await db.gardenLayout.add(copyLayoutToYear(source, target, await db.plants.toArray()));
    }

    const settings = (await db.settings.toArray())[0];
    if (settings?.id != null) await db.settings.update(settings.id, { seasonStarted: target });
    else await db.settings.add({ notifications: true, theme: 'light', seasonStarted: target });
  });
  scheduleDailyWateringSummary();
}
