const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createServer } = require('node:http');
async function setup(extraEnv = {}) {
  const { createApp, gpxForRun } = await import('../server/index.mjs');
  const server = createServer(createApp({ PUBLIC_URL: 'http://localhost:8787', STRAVA_CLIENT_ID: 'test', STRAVA_CLIENT_SECRET: 'test', ...extraEnv }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}`, gpxForRun };
}
test('health, configuration, and unauthorized OAuth requests', async () => {
  const { server, url } = await setup();
  try {
    assert.equal((await (await fetch(`${url}/health`)).json()).ok, true);
    assert.deepEqual(await (await fetch(`${url}/config`)).json(), { strava: true, whoop: false });
    assert.equal((await fetch(`${url}/oauth/strava/start?challenge=bad`, { redirect: 'manual' })).status, 400);
    assert.equal((await fetch(`${url}/oauth/strava/callback?state=made-up&code=abc`, { redirect: 'manual' })).status, 400);
    assert.equal((await fetch(`${url}/oauth/whoop/start?challenge=bad`, { redirect: 'manual' })).status, 503);
    assert.equal((await fetch(`${url}/oauth/redeem`, { method: 'POST', body: JSON.stringify({ ticket: 'fake', verifier: 'fake' }) })).status, 400);
  } finally { server.close(); }
});
test('OAuth start uses fixed callback, restricted scope, unpredictable state', async () => {
  const { server, url } = await setup();
  try {
    const challenge = createHash('sha256').update('verifier').digest('hex');
    const response = await fetch(`${url}/oauth/strava/start?challenge=${challenge}`, { redirect: 'manual' });
    const destination = new URL(response.headers.get('location'));
    assert.equal(destination.origin, 'https://www.strava.com');
    assert.equal(destination.searchParams.get('redirect_uri'), 'http://localhost:8787/oauth/strava/callback');
    assert.equal(destination.searchParams.get('scope'), 'activity:write');
    assert.ok(destination.searchParams.get('state').length > 40);
  } finally { server.close(); }
});
test('GPX never shares journal text and preserves timestamps', async () => {
  const { gpxForRun } = await setup().then(value => { value.server.close(); return value; });
  const gpx = gpxForRun({ note: '<fast>&', points: [{ latitude: 40, longitude: -70, timestamp: Date.UTC(2026, 0, 1) }] });
  assert.doesNotMatch(gpx, /fast/); assert.match(gpx, /Day One run/); assert.match(gpx, /2026-01-01T00:00:00.000Z/);
});

test('GPX keeps paused route sections apart', async () => {
  const { gpxForRun } = await import('../server/index.mjs');
  const points = [
    { latitude: 40, longitude: -70, timestamp: 1000, breakAfter: true },
    { latitude: 41, longitude: -71, timestamp: 2000 },
  ];
  assert.equal((gpxForRun({ points }).match(/<trkseg>/g) || []).length, 2);
});

test('OAuth connection capacity is five per provider', async () => {
  const { server, url } = await setup({ WHOOP_CLIENT_ID: 'test', WHOOP_CLIENT_SECRET: 'test' });
  try {
    const challenge = createHash('sha256').update('verifier').digest('hex');
    for (let i = 0; i < 5; i++) {
      assert.equal((await fetch(`${url}/oauth/strava/start?challenge=${challenge}`, { redirect: 'manual' })).status, 302);
    }
    assert.equal((await fetch(`${url}/oauth/strava/start?challenge=${challenge}`, { redirect: 'manual' })).status, 429);
    assert.equal((await fetch(`${url}/oauth/whoop/start?challenge=${challenge}`, { redirect: 'manual' })).status, 302);
  } finally { server.close(); }
});
