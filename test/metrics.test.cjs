const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const output = mkdtempSync(join(tmpdir(), 'runner-metrics-'));
execFileSync('node_modules/.bin/tsc', ['--ignoreConfig', 'src/lib/metrics.ts', '--target', 'es2022', '--module', 'commonjs', '--outDir', output, '--skipLibCheck'], { cwd: join(__dirname, '..') });
const { addPoint, distanceAtFinish, elapsed, MILE, miles, pace, streaks } = require(join(output, 'metrics.js'));
const run = (date, distanceMeters = MILE) => ({ startedAt: `${date}T12:00:00`, distanceMeters });
test('streak starts today or yesterday and counts each day once', () => {
  const days = [run('2026-12-27'), run('2026-12-28'), run('2026-12-28'), run('2026-12-29', 500)];
  assert.deepEqual(streaks(days, new Date('2026-12-29T13:00:00')), { current: 2, best: 2, todayDone: false, totalDays: 2 });
  assert.equal(streaks([...days, run('2026-12-29')], new Date('2026-12-29T13:00:00')).current, 3);
});
test('pace and distance', () => { assert.equal(miles(MILE), 1); assert.equal(pace(MILE, 505), '8:25'); assert.equal(pace(0, 100), '—'); });
test('GPS discards inaccurate and implausible fixes', () => {
  const base = { points: [], distanceMeters: 0 };
  const fix = (lat, time, accuracy = 5) => ({ latitude: lat, longitude: 0, timestamp: time, accuracy });
  const first = addPoint(base, fix(0, 1000)).run;
  assert.equal(addPoint(first, fix(.01, 2000)).run.distanceMeters, 0);
  assert.equal(addPoint(first, fix(.001, 200000, 60)).run.distanceMeters, 0);
  assert.ok(addPoint(first, fix(.001, 200000)).run.distanceMeters > 100);
});
test('GPS crosses a mile once', () => {
  const base = { points: [{ latitude: 0, longitude: 0, timestamp: 1000, accuracy: 5 }], distanceMeters: 1590 };
  const result = addPoint(base, { latitude: .0003, longitude: 0, timestamp: 21000, accuracy: 5 });
  assert.deepEqual(result.crossed, [1]);
});

test('resume starts a new segment without adding paused movement', () => {
  const base = { points: [{ latitude: 0, longitude: 0, timestamp: 1000, accuracy: 5, breakAfter: true }], distanceMeters: 100 };
  const next = addPoint(base, { latitude: .01, longitude: 0, timestamp: 200000, accuracy: 5 });
  assert.equal(next.run.distanceMeters, 100);
  assert.equal(next.run.points.length, 2);
});

test('saved duration uses the finish tap, not the final GPS wait', () => {
  const startedAt = '2026-12-29T12:00:00.000Z';
  const finishedAt = Date.parse(startedAt) + 600000;
  assert.equal(elapsed({ startedAt, pausedMillis: 0 }, finishedAt), 600);
  assert.equal(elapsed({ startedAt, pausedMillis: 60000, pausedAt: finishedAt - 10000 }, finishedAt), 530);
  assert.equal(pace(MILE, 600), '10:00');
});

test('GPS after the finish tap never changes saved distance', () => {
  const points = [
    { latitude: 0, longitude: 0, timestamp: 1000, accuracy: 5 },
    { latitude: .001, longitude: 0, timestamp: 20000, accuracy: 5 },
    { latitude: .002, longitude: 0, timestamp: 30000, accuracy: 5 },
  ];
  const saved = distanceAtFinish({ points, distanceMeters: 222, pausedMillis: 0 }, 25000);
  assert.equal(saved.points.length, 2);
  assert.ok(saved.distanceMeters > 100 && saved.distanceMeters < 120);
});
