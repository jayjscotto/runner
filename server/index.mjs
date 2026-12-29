import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const PROVIDERS = {
  strava: { auth: 'https://www.strava.com/oauth/authorize', token: 'https://www.strava.com/oauth/token', scope: 'activity:write' },
  whoop: { auth: 'https://api.prod.whoop.com/oauth/oauth2/auth', token: 'https://api.prod.whoop.com/oauth/oauth2/token', scope: 'read:recovery offline' },
};
const expire = entries => { for (const [key, value] of entries) if (Date.now() - value.at > 300000) entries.delete(key); };
const providerCount = (entries, provider) => [...entries.values()].filter(entry => entry.provider === provider).length;
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const redirect = (res, url) => { res.writeHead(302, { location: url, 'cache-control': 'no-store' }); res.end(); };
const fail = (res, status, message) => json(res, status, { error: message });
const body = async req => { let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 2_000_000) throw new Error('Request too large'); } return JSON.parse(raw || '{}'); };
const params = (input, keys) => Object.fromEntries(keys.map(key => [key, input[key]]));
const tokenRequest = async (provider, input) => {
  const response = await fetch(PROVIDERS[provider].token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(input) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${provider} token request failed (${response.status})`);
  return params(data, ['access_token', 'refresh_token', 'expires_at', 'expires_in', 'scope']);
};
export const gpxForRun = run => {
  const segments = [[]];
  for (const point of run.points) {
    segments[segments.length - 1].push(point);
    if (point.breakAfter) segments.push([]);
  }
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Day One" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Day One run</name><type>running</type>${segments.filter(segment => segment.length).map(segment => `<trkseg>${segment.map(point => `<trkpt lat="${point.latitude}" lon="${point.longitude}"><time>${new Date(point.timestamp).toISOString()}</time></trkpt>`).join('')}</trkseg>`).join('')}</trk></gpx>`;
};

export function createApp(env = process.env) {
  const pending = new Map();
  const tickets = new Map();
  const publicUrl = env.PUBLIC_URL?.replace(/\/$/, '');
  if (!publicUrl) throw new Error('PUBLIC_URL must be set to the public HTTPS URL of this service');
  if (!publicUrl.startsWith('https://') && !/^http:\/\/localhost(:\d+)?$/.test(publicUrl)) throw new Error('PUBLIC_URL must use HTTPS outside localhost');
  return async (req, res) => {
    try {
      const url = new URL(req.url, publicUrl);
      if (url.pathname === '/health') return json(res, 200, { ok: true });
      if (url.pathname === '/config') return json(res, 200, { strava: !!(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET), whoop: !!(env.WHOOP_CLIENT_ID && env.WHOOP_CLIENT_SECRET) });
      const match = url.pathname.match(/^\/oauth\/(strava|whoop)\/(start|callback)$/);
      if (match) {
        const [, provider, action] = match;
        const clientId = env[`${provider.toUpperCase()}_CLIENT_ID`];
        const secret = env[`${provider.toUpperCase()}_CLIENT_SECRET`];
        if (!clientId || !secret) return fail(res, 503, `${provider} developer credentials are not configured`);
        if (action === 'start') {
          const challenge = url.searchParams.get('challenge');
          if (!challenge || !/^[a-f0-9]{64}$/.test(challenge)) return fail(res, 400, 'Invalid PKCE challenge');
          expire(pending); expire(tickets);
          if (providerCount(pending, provider) >= 5) return fail(res, 429, 'Too many pending authorizations');
          const state = randomBytes(24).toString('hex');
          pending.set(state, { provider, challenge, at: Date.now() });
          const auth = new URL(PROVIDERS[provider].auth);
          auth.searchParams.set('client_id', clientId);
          auth.searchParams.set('redirect_uri', `${publicUrl}/oauth/${provider}/callback`);
          auth.searchParams.set('response_type', 'code');
          auth.searchParams.set('scope', PROVIDERS[provider].scope);
          auth.searchParams.set('state', state);
          if (provider === 'strava') auth.searchParams.set('approval_prompt', 'auto');
          return redirect(res, auth.toString());
        }
        const state = url.searchParams.get('state');
        expire(pending);
        const entry = pending.get(state);
        pending.delete(state);
        if (!entry || entry.provider !== provider || Date.now() - entry.at > 300000) return fail(res, 400, 'Invalid or expired authorization state');
        const destination = new URL('dayone://connect');
        destination.searchParams.set('provider', provider);
        if (url.searchParams.get('error') || !url.searchParams.get('code')) { destination.searchParams.set('error', 'Authorization was declined'); return redirect(res, destination.toString()); }
        const token = await tokenRequest(provider, { client_id: clientId, client_secret: secret, code: url.searchParams.get('code'), grant_type: 'authorization_code', redirect_uri: `${publicUrl}/oauth/${provider}/callback` });
        const ticket = randomBytes(32).toString('hex');
        expire(tickets);
        if (providerCount(tickets, provider) >= 5) return fail(res, 429, 'Too many pending authorizations');
        tickets.set(ticket, { provider, token, challenge: entry.challenge, at: Date.now() });
        destination.searchParams.set('ticket', ticket);
        return redirect(res, destination.toString());
      }
      if (req.method === 'POST' && url.pathname === '/oauth/redeem') {
        const { ticket, verifier } = await body(req);
        expire(tickets);
        const entry = tickets.get(ticket); tickets.delete(ticket);
        if (!entry || Date.now() - entry.at > 300000 || typeof verifier !== 'string') return fail(res, 400, 'Invalid or expired ticket');
        const digest = createHash('sha256').update(verifier).digest('hex');
        if (!timingSafeEqual(Buffer.from(digest), Buffer.from(entry.challenge))) return fail(res, 403, 'Invalid verifier');
        return json(res, 200, entry.token);
      }
      const refresh = url.pathname.match(/^\/oauth\/(strava|whoop)\/refresh$/);
      if (req.method === 'POST' && refresh) {
        const provider = refresh[1]; const { refresh_token } = await body(req);
        if (!refresh_token || typeof refresh_token !== 'string') return fail(res, 400, 'Refresh token required');
        const token = await tokenRequest(provider, { client_id: env[`${provider.toUpperCase()}_CLIENT_ID`], client_secret: env[`${provider.toUpperCase()}_CLIENT_SECRET`], grant_type: 'refresh_token', refresh_token });
        return json(res, 200, token);
      }
      if (req.method === 'POST' && url.pathname === '/whoop/recovery') {
        const { access_token } = await body(req);
        if (!access_token || typeof access_token !== 'string') return fail(res, 400, 'Access token required');
        const response = await fetch('https://api.prod.whoop.com/developer/v2/recovery?limit=1', { headers: { authorization: `Bearer ${access_token}` } });
        if (!response.ok) return fail(res, response.status, 'Could not fetch WHOOP recovery');
        const data = await response.json();
        return json(res, 200, { recovery: data.records?.[0] ?? null });
      }
      if (req.method === 'POST' && url.pathname === '/strava/upload') {
        const { access_token, run } = await body(req);
        if (!access_token || !run || !Array.isArray(run.points) || run.points.length < 2 || run.points.length > 15000 || !run.endedAt || !run.id) return fail(res, 400, 'A completed GPS run with at least 2 points is required');
        if (run.points.some(p => !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude) || !Number.isFinite(p.timestamp) || Math.abs(p.latitude) > 90 || Math.abs(p.longitude) > 180)) return fail(res, 400, 'Invalid GPS points');
        const form = new FormData();
        form.set('file', new Blob([gpxForRun(run)], { type: 'application/gpx+xml' }), `day-one-${run.id}.gpx`);
        form.set('data_type', 'gpx'); form.set('sport_type', 'Run'); form.set('name', 'Day One run'); form.set('external_id', `day-one-${run.id}`);
        const response = await fetch('https://www.strava.com/api/v3/uploads', { method: 'POST', headers: { authorization: `Bearer ${access_token}` }, body: form });
        if (!response.ok) return fail(res, response.status, `Strava upload failed (${response.status})`);
        const data = await response.json();
        return json(res, 200, { id: data.id, status: data.status, activity_id: data.activity_id });
      }
      fail(res, 404, 'Not found');
    } catch (error) { fail(res, error.message === 'Request too large' ? 413 : 500, error instanceof Error ? error.message : 'Unexpected error'); }
  };
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  createServer(createApp()).listen(Number(process.env.PORT || 8787), () => console.log(`OAuth service listening on ${process.env.PORT || 8787}`));
}
