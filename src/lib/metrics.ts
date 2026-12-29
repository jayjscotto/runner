export const MILE = 1609.344;
export type Point = { latitude: number; longitude: number; timestamp: number; accuracy: number | null; breakAfter?: boolean };
export type Run = {
  id: string; startedAt: string; endedAt?: string; distanceMeters: number;
  elapsedSeconds: number; pausedAt?: number; pausedMillis: number;
  points: Point[]; note: string; stravaUploadId?: number;
};
export const miles = (meters: number) => meters / MILE;
export const pace = (meters: number, seconds: number) => {
  if (meters < 20 || seconds < 1) return '—';
  const perMile = Math.round(seconds / miles(meters));
  return `${Math.floor(perMile / 60)}:${String(perMile % 60).padStart(2, '0')}`;
};
export const elapsed = (run: Run, now = Date.now()) => Math.max(0, Math.floor(((run.pausedAt || now) - Date.parse(run.startedAt) - run.pausedMillis) / 1000));
export const dateKey = (date: string | Date) => {
  const value = typeof date === 'string' ? new Date(date) : date;
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
export function streaks(runs: Run[], now = new Date()) {
  const days = new Set(runs.filter(r => r.distanceMeters >= MILE).map(r => dateKey(r.startedAt)));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let cursor = new Date(today);
  if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let current = 0;
  while (days.has(dateKey(cursor))) { current++; cursor.setDate(cursor.getDate() - 1); }
  const sorted = [...days].sort();
  let best = 0; let chain = 0; let previous: Date | undefined;
  for (const key of sorted) {
    const day = new Date(`${key}T12:00:00`);
    chain = previous && Math.round((day.getTime() - previous.getTime()) / 86400000) === 1 ? chain + 1 : 1;
    best = Math.max(best, chain); previous = day;
  }
  return { current, best, todayDone: days.has(dateKey(today)), totalDays: days.size };
}

const haversine = (a: Point, b: Point) => {
  const rad = Math.PI / 180;
  const deltaLat = (b.latitude - a.latitude) * rad;
  const deltaLon = (b.longitude - a.longitude) * rad;
  const x = Math.sin(deltaLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(deltaLon / 2) ** 2;
  return 12742000 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};
export function addPoint(run: Run, point: Point) {
  if (run.pausedAt || (point.accuracy != null && point.accuracy > 35)) return { run, crossed: [] as number[] };
  const last = run.points[run.points.length - 1];
  if (!last || last.breakAfter) return { run: { ...run, points: [...run.points, point] }, crossed: [] as number[] };
  const deltaSeconds = (point.timestamp - last.timestamp) / 1000;
  if (deltaSeconds <= 0) return { run, crossed: [] as number[] };
  const distance = haversine(last, point);
  if (distance < 4 || distance / deltaSeconds > 12) return { run, crossed: [] as number[] };
  const total = run.distanceMeters + distance;
  const crossed = Array.from({ length: Math.floor(total / MILE) - Math.floor(run.distanceMeters / MILE) }, (_, i) => Math.floor(run.distanceMeters / MILE) + i + 1);
  return { run: { ...run, distanceMeters: total, points: [...run.points, point] }, crossed };
}

export function distanceAtFinish(run: Run, finishedAt: number): Run {
  return run.points.filter(point => point.timestamp <= finishedAt).reduce<Run>(
    (current, point) => addPoint(current, point).run,
    { ...run, distanceMeters: 0, points: [], pausedAt: undefined }
  );
}
