import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db, type Plant, type Task } from './db';
import { needsWatering } from './utils';
import { isPlantActiveOn } from './seasons';

const DEFAULT_HOUR = 9;
const WATERING_DAILY_ID = 900001;
const WATERING_HOUR = 7;
// Giorni di riepilogo programmati in anticipo (un id per giorno, da WATERING_DAILY_ID in poi)
const WATERING_DAYS_AHEAD = 14;
const WATERING_IDS = Array.from({ length: WATERING_DAYS_AHEAD }, (_, i) => ({ id: WATERING_DAILY_ID + i }));

const CATEGORY_EMOJI: Record<Task['category'], string> = {
  watering: '💧',
  fertilizing: '🌿',
  pruning: '✂️',
  harvesting: '🌾',
  planting: '🌱',
  other: '📝',
};

function notificationIdFor(taskId: number): number {
  // Capacitor accetta id numerici a 32 bit; tasks.id parte da 1, è già sicuro.
  return taskId;
}

async function notificationsAllowed(): Promise<boolean> {
  const settings = await db.settings.toArray().then(s => s[0]);
  if (settings && settings.notifications === false) return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const r = await LocalNotifications.checkPermissions();
      return r.display === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

function buildScheduleDate(dueDate: Date | string, hour: number): Date {
  const d = new Date(dueDate);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export async function scheduleTaskNotification(task: Task): Promise<void> {
  if (!task.id || task.completed) return;
  if (!(await notificationsAllowed())) return;

  const settings = await db.settings.toArray().then(s => s[0]);
  const hour = settings?.reminderHour ?? DEFAULT_HOUR;
  const at = buildScheduleDate(task.dueDate, hour);
  if (at.getTime() <= Date.now()) return; // niente notifiche per task già passate

  const id = notificationIdFor(task.id);
  const emoji = CATEGORY_EMOJI[task.category] ?? '📝';

  try {
    await LocalNotifications.cancel({ notifications: [{ id }] }).catch(() => {});
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title: `${emoji} ${task.title}`,
          body: task.description || 'Promemoria OrtoManager',
          schedule: { at },
          smallIcon: 'ic_stat_icon_config_sample',
          extra: { taskId: task.id },
        },
      ],
    });
  } catch (e) {
    console.warn('[notifications] schedule failed', e);
  }
}

export async function cancelTaskNotification(taskId: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notificationIdFor(taskId) }] });
  } catch (e) {
    console.warn('[notifications] cancel failed', e);
  }
}

export async function rescheduleAllPendingTasks(): Promise<number> {
  if (!(await notificationsAllowed())) return 0;
  const tasks = await db.tasks.filter(t => !t.completed).toArray();
  let count = 0;
  for (const t of tasks) {
    if (!t.id) continue;
    await scheduleTaskNotification(t);
    count++;
  }
  return count;
}

export async function cancelAllTaskNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
    }
  } catch (e) {
    console.warn('[notifications] cancelAll failed', e);
  }
}

function buildWateringNotification(plants: Plant[], id: number, at: Date) {
  // Conta le piante da innaffiare nel giorno in cui arriva la notifica, non oggi.
  const todo = plants.filter(p => isPlantActiveOn(p, at) && needsWatering(p, at));

  const title = todo.length === 0
    ? '💧 Promemoria innaffiatura'
    : (todo.length === 1
        ? '💧 1 pianta da innaffiare oggi'
        : `💧 ${todo.length} piante da innaffiare oggi`);

  const names = todo.map(p => p.name).join(', ');
  const body = todo.length === 0
    ? 'Nessuna pianta da innaffiare oggi'
    : (names.length > 200 ? names.slice(0, 197) + '...' : names);

  return {
    id,
    title,
    body,
    schedule: { at },
    smallIcon: 'ic_stat_icon_config_sample',
    extra: { kind: 'watering-summary' },
  };
}

// Notifica giornaliera alle 7:00 con elenco piante da innaffiare quel giorno.
// Programma una notifica singola per ognuno dei prossimi giorni: su Android la
// ripetizione con "at" usa come intervallo il tempo mancante alla prima notifica
// (non 24 ore), e il testo resterebbe fermo al giorno della programmazione.
// Va richiamata all'apertura dell'app e quando cambiano le piante.
export async function scheduleDailyWateringSummary(): Promise<void> {
  if (!(await notificationsAllowed())) return;

  const plants = await db.plants.toArray();
  const first = new Date();
  first.setHours(WATERING_HOUR, 0, 0, 0);
  if (first.getTime() <= Date.now()) first.setDate(first.getDate() + 1);

  const notifications = WATERING_IDS.map(({ id }, i) => {
    const at = new Date(first);
    at.setDate(first.getDate() + i);
    return buildWateringNotification(plants, id, at);
  });

  try {
    await LocalNotifications.cancel({ notifications: WATERING_IDS }).catch(() => {});
    await LocalNotifications.schedule({ notifications });
  } catch (e) {
    console.warn('[notifications] watering summary schedule failed', e);
  }
}

export async function cancelDailyWateringSummary(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: WATERING_IDS });
  } catch (e) {
    console.warn('[notifications] watering summary cancel failed', e);
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    if ('Notification' in window) {
      const r = await Notification.requestPermission();
      return r === 'granted';
    }
    return false;
  }
  try {
    const check = await LocalNotifications.checkPermissions();
    if (check.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}
