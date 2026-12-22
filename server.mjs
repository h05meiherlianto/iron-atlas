import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { analyze } from './lib/atlas.mjs';
import { demoData } from './lib/demo.mjs';

const PORT = Number(process.env.PORT || 3000);
const CLIENT_ID = process.env.HEVY_CLIENT_ID || '';
const CLIENT_SECRET = process.env.HEVY_CLIENT_SECRET || '';
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const REDIRECT_URI = `${BASE_URL}/oauth/callback`;
const API = 'https://api.hevyapp.com';

// Sessions live in memory: tokens never reach the browser. A restart simply
// asks users to reconnect, which is acceptable for the hackathon build.
const sessions = new Map();
const pendingStates = new Map();

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}
function json(res, status, data) {
  send(res, status, JSON.stringify(data), { 'content-type': 'application/json' });
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((p) => p.trim().split('=').map(decodeURIComponent)).filter((p) => p.length === 2));
}

async function tokenRequest(params) {
  const res = await fetch('https://hevy.com/api/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  return res.json();
}

async function refreshIfNeeded(session) {
  if (Date.now() < session.expiresAt - 60000) return;
  const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
  session.accessToken = data.access_token;
  session.refreshToken = data.refresh_token;
  session.expiresAt = Date.now() + data.expires_in * 1000;
}

async function apiGet(session, path) {
  await refreshIfNeeded(session);
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${session.accessToken}` } });
  if (!res.ok) throw new Error(`Hevy API ${path} failed: ${res.status}`);
  return res.json();
}

async function fetchAll(session, path, key, pageSize, maxPages) {
  const items = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const data = await apiGet(session, `${path}${sep}page=${page}&pageSize=${pageSize}`);
    const batch = data[key] || data.items || [];
    items.push(...batch);
    if (batch.length < pageSize || (data.page_count && page >= data.page_count)) break;
  }
  return items;
}

async function handleAtlas(req, res) {
  const session = sessions.get(cookies(req).ia_session);
  if (!session) return json(res, 401, { error: 'not_connected' });
  try {
    const [workouts, templates, measurements] = await Promise.all([
      fetchAll(session, '/v1/workouts', 'workouts', 10, 40),
      fetchAll(session, '/v1/exercise_templates', 'exercise_templates', 100, 15),
      fetchAll(session, '/v1/body_measurements', 'body_measurements', 10, 12).catch(() => []),
    ]);
    return json(res, 200, {
      user: { username: session.username, profilePic: session.profilePic },
      demo: false,
      atlas: analyze(workouts, templates, measurements),
    });
  } catch (err) {
    return json(res, 502, { error: 'hevy_api_error', detail: String(err.message || err) });
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, BASE_URL);
  try {
    if (url.pathname === '/api/status') {
      const session = sessions.get(cookies(req).ia_session);
      return json(res, 200, {
        oauthConfigured: Boolean(CLIENT_ID && CLIENT_SECRET),
        connected: Boolean(session),
        username: session?.username || null,
      });
    }
    if (url.pathname === '/api/demo') {
      const { workouts, templates, measurements } = demoData();
      return json(res, 200, { user: { username: 'demo_lifter' }, demo: true, atlas: analyze(workouts, templates, measurements) });
    }
    if (url.pathname === '/api/atlas') return await handleAtlas(req, res);
    if (url.pathname === '/auth/hevy') {
      if (!CLIENT_ID) return send(res, 503, 'OAuth is not configured yet.');
      const state = randomBytes(16).toString('hex');
      pendingStates.set(state, Date.now());
      const target = `https://hevy.com/oauth/authorize?client_id=${encodeURIComponent(CLIENT_ID)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${state}`;
      return send(res, 302, '', { location: target });
    }
    if (url.pathname === '/oauth/callback') {
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code');
      const known = pendingStates.get(state);
      pendingStates.delete(state);
      if (!known || Date.now() - known > 10 * 60000 || !code) {
        return send(res, 302, '', { location: '/?error=oauth' });
      }
      const data = await tokenRequest({ grant_type: 'authorization_code', code });
      const sessionId = randomBytes(24).toString('hex');
      sessions.set(sessionId, {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Date.now() + data.expires_in * 1000,
        userId: data.user_id,
        username: data.username,
        profilePic: data.profile_pic,
      });
      return send(res, 302, '', {
        location: '/',
        'set-cookie': `ia_session=${sessionId}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}${BASE_URL.startsWith('https') ? '; Secure' : ''}`,
      });
    }
    if (url.pathname === '/auth/logout') {
      sessions.delete(cookies(req).ia_session);
      return send(res, 302, '', { location: '/', 'set-cookie': 'ia_session=; HttpOnly; Path=/; Max-Age=0' });
    }
    if (url.pathname === '/hevy-webhook' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const { createHmac } = await import('node:crypto');
      const expected = `sha256=${createHmac('sha256', CLIENT_SECRET).update(raw).digest('hex')}`;
      const received = req.headers['hevy-signature'] || '';
      const ok = received.length === expected.length
        && timingSafeEqual(Buffer.from(received), Buffer.from(expected));
      return send(res, ok ? 200 : 401, ok ? 'ok' : 'bad signature');
    }

    const filePath = url.pathname === '/' ? '/index.html' : url.pathname;
    const safe = normalize(filePath).replace(/^(\.\.[/\\])+/, '');
    const data = await readFile(join(process.cwd(), 'public', safe));
    return send(res, 200, data, { 'content-type': MIME[extname(safe)] || 'application/octet-stream' });
  } catch {
    return send(res, 404, 'Not found');
  }
});

server.listen(PORT, () => {
  console.log(`Iron Atlas on ${BASE_URL} (OAuth ${CLIENT_ID ? 'configured' : 'NOT configured'})`);
});
