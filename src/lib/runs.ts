import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { addPoint, elapsed, MILE, Run } from './metrics';
export { addPoint, dateKey, elapsed, miles, pace, streaks, MILE } from './metrics';
export type { Point, Run } from './metrics';
export const TRACK_TASK = 'runner-track-location';
const ACTIVE_KEY = 'runner.active.v1';
const HISTORY_KEY = 'runner.history.v1';

let updateQueue: Promise<unknown> = Promise.resolve();
export async function getActive(): Promise<Run | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_KEY);
  return raw ? JSON.parse(raw) as Run : null;
}
export async function getHistory(): Promise<Run[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  return raw ? JSON.parse(raw) as Run[] : [];
}
export async function startRun() {
  const existing = await getActive();
  if (existing) return existing;
  const run: Run = { id: `${Date.now()}`, startedAt: new Date().toISOString(), distanceMeters: 0, elapsedSeconds: 0, pausedMillis: 0, points: [], note: '' };
  await AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(run));
  return run;
}
export async function pauseRun(paused: boolean) {
  await updateQueue;
  const run = await getActive();
  if (!run) return null;
  if (paused && !run.pausedAt) run.pausedAt = Date.now();
  if (!paused && run.pausedAt) { run.pausedMillis += Date.now() - run.pausedAt; run.pausedAt = undefined; }
  await AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(run));
  return run;
}
export async function finishRun(note: string) {
  await updateQueue;
  const run = await getActive();
  if (!run) throw new Error('No run in progress');
  run.elapsedSeconds = elapsed(run);
  run.endedAt = new Date().toISOString(); run.note = note.trim();
  const history = await getHistory();
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify([run, ...history]));
  await AsyncStorage.removeItem(ACTIVE_KEY);
  return run;
}
export async function updateRun(updated: Run) {
  const history = await getHistory();
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history.map(run => run.id === updated.id ? updated : run)));
}
export function recordLocations(locations: Location.LocationObject[]) {
  const job = updateQueue.then(async () => {
    let run = await getActive();
    if (!run || run.pausedAt) return;
    const crossed: number[] = [];
    for (const fix of locations) {
      const result = addPoint(run, { latitude: fix.coords.latitude, longitude: fix.coords.longitude, timestamp: fix.timestamp, accuracy: fix.coords.accuracy });
      run = result.run; crossed.push(...result.crossed);
    }
    await AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(run));
    for (const mile of crossed) {
      try {
        await Notifications.scheduleNotificationAsync({ content: { title: `MILE ${mile} COMPLETE`, body: `Keep moving. You're building something big.`, sound: 'default' }, trigger: null });
      } catch { /* Notifications may be disabled; tracking must continue. */ }
    }
  });
  updateQueue = job.catch(() => undefined);
  return job;
}

TaskManager.defineTask(TRACK_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { locations } = data as { locations: Location.LocationObject[] };
  await recordLocations(locations);
});
