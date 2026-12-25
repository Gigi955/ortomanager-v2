import { db, Task } from './db';
import { scheduleDailyWateringSummary } from './notifications';

// Quando si completa un'attività di irrigazione collegata a una pianta,
// aggiorna anche l'ultima annaffiatura di quella pianta (lastWatered),
// così la card non resta "in ritardo".
export async function syncPlantWateredFromTask(
  task: Pick<Task, 'category' | 'plantId'>
): Promise<void> {
  if (task.category !== 'watering' || task.plantId == null) return;
  try {
    const updated = await db.plants.update(task.plantId, { lastWatered: new Date() });
    if (updated > 0) scheduleDailyWateringSummary();
  } catch (err) {
    console.error('Errore aggiornamento annaffiatura da attività', err);
  }
}
