import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getKv } from '@/data/repo';

/** Daily reminder schedule from the PRD (section 9), editable in Coach settings. */

export interface Reminder {
  id: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
  enabled: boolean;
  /** 1 = Sunday … 7 = Saturday (expo weekly trigger). Omit for daily. */
  weekday?: number;
}

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 'wake', title: 'Wake + check-in', body: '500 ml water, then a 20-second check-in.', hour: 6, minute: 45, enabled: true },
  { id: 'pregym', title: 'Pre-gym meal', body: 'Banana + black coffee.', hour: 7, minute: 15, enabled: true },
  { id: 'warmup', title: 'Leave for gym', body: 'Gym at 8. Warm-up is ready in the app.', hour: 7, minute: 55, enabled: true },
  { id: 'postgym', title: 'Shake + log workout', body: 'Whey + 5 g creatine. Log your workout while it is fresh.', hour: 9, minute: 5, enabled: true },
  { id: 'lunch', title: 'Lunch', body: 'Did lunch have its protein bolt-on?', hour: 13, minute: 30, enabled: true },
  { id: 'dinner', title: 'Dinner', body: 'Log today’s meals in the Food tab.', hour: 20, minute: 30, enabled: true },
  { id: 'sleep', title: 'Wind down · log day', body: 'Close the day in Today. Protect 7–8 hours of sleep.', hour: 22, minute: 0, enabled: true },
  { id: 'weekly', title: 'Weekly check-in', body: 'Fasted weight, waist, and your bi-weekly goals.', hour: 7, minute: 0, enabled: true, weekday: 2 },
];

// AndroidImportance.DEFAULT (the enum trips the import lint rule).
const IMPORTANCE_DEFAULT = 5 as Notifications.AndroidImportance;
const IMPORTANCE_HIGH = 6 as Notifications.AndroidImportance;

let handlerSet = false;

export async function applyReminders(reminders: Reminder[]): Promise<{ ok: boolean; reason?: string }> {
  if (Platform.OS === 'web') return { ok: false, reason: 'Reminders work on the phone only.' };
  if (!handlerSet) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    handlerSet = true;
  }
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const req = await Notifications.requestPermissionsAsync();
    if (!req.granted) return { ok: false, reason: 'Notifications are turned off for Recomp90 in Android settings.' };
  }
  await Notifications.setNotificationChannelAsync('coach', { name: 'Coach reminders', importance: IMPORTANCE_DEFAULT });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of reminders) {
    if (!r.enabled) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body },
      trigger:
        r.weekday != null
          ? { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: r.weekday, hour: r.hour, minute: r.minute, channelId: 'coach' }
          : { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: r.hour, minute: r.minute, channelId: 'coach' },
    });
  }
  return { ok: true };
}

export async function loadReminders(db: SQLiteDatabase): Promise<Reminder[]> {
  const saved = await getKv<Reminder[]>(db, 'reminders');
  if (!saved) return DEFAULT_REMINDERS;
  // Keep reminders added in later app versions.
  return DEFAULT_REMINDERS.map((d) => {
    const s = saved.find((x) => x.id === d.id);
    return s ? { ...s, title: d.title, body: d.body } : d;
  });
}

/** Rest-over alert that fires even with the phone locked. Returns the notification id. */
export async function scheduleRestAlert(seconds: number, body: string): Promise<string | null> {
  if (Platform.OS === 'web' || seconds < 5) return null;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      const req = await Notifications.requestPermissionsAsync();
      if (!req.granted) return null;
    }
    if (!handlerSet) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: false, shouldPlaySound: true, shouldSetBadge: false }),
      });
      handlerSet = true;
    }
    await Notifications.setNotificationChannelAsync('rest', { name: 'Rest timer', importance: IMPORTANCE_HIGH, vibrationPattern: [0, 400, 200, 400] });
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest over', body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(seconds), channelId: 'rest' },
    });
  } catch {
    return null;
  }
}

export async function cancelRestAlert(id: string | null): Promise<void> {
  if (!id || Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}
