import { readFile } from 'node:fs/promises';
import {
  createCipheriv, createDecipheriv, createHash, createHmac,
  randomBytes, timingSafeEqual,
} from 'node:crypto';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from './atlas.mjs';
import { demoData } from './demo.mjs';

const PORT = Number(process.env.PORT || 3000);
const CLIENT_ID = process.env.HEVY_CLIENT_ID || '';
const CLIENT_SECRET = process.env.HEVY_CLIENT_SECRET || '';
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const REDIRECT_URI = `${BASE_URL}/oauth/callback`;
const API = 'https://api.hevyapp.com';
const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Stateless sessions: the Hevy tokens live in an AES-256-GCM encrypted,
// HttpOnly cookie keyed by the client secret, so the app runs unchanged on a
// long-lived Node server or on serverless functions. Tokens are never exposed
// to page JavaScript.
const KEY = createHash('sha256').update(CLIENT_SECRET || 'iron-atlas-dev').digest();

function seal(payload) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}
function unseal(value) {
  try {
    const raw = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}
function json(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), { 'content-type': 'application/json', ...headers });
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((p) => p.trim().split('=').map(decodeURIComponent)).filter((p) => p.length === 2));
}
function sessionCookie(session) {
  const secure = BASE_URL.startsWith('https') ? '; Secure' : '';
  return `ia_session=${seal(session)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}${secure}`;
}
function readSession(req) {
  const raw = cookies(req).ia_session;
  return raw ? unseal(raw) : null;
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

// Returns true when the session was refreshed and must be re-sealed.
async function refreshIfNeeded(session) {
  if (Date.now() < session.expiresAt - 60000) return false;
  const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
  session.accessToken = data.access_token;
  session.refreshToken = data.refresh_token;
  session.expiresAt = Date.now() + data.expires_in * 1000;
  return true;
}

async function apiGet(session, path) {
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
  const session = readSession(req);
  if (!session) return json(res, 401, { error: 'not_connected' });
  try {
    const refreshed = await refreshIfNeeded(session);
    const [workouts, templates, measurements] = await Promise.all([
      fetchAll(session, '/v1/workouts', 'workouts', 10, 40),
      fetchAll(session, '/v1/exercise_templates', 'exercise_templates', 100, 15),
      fetchAll(session, '/v1/body_measurements', 'body_measurements', 10, 12).catch(() => []),
    ]);
    const headers = refreshed ? { 'set-cookie': sessionCookie(session) } : {};
    return json(res, 200, {
      user: { username: session.username, profilePic: session.profilePic },
      demo: false,
      atlas: analyze(workouts, templates, measurements),
    }, headers);
  } catch (err) {
    return json(res, 502, { error: 'hevy_api_error', detail: String(err.message || err) });
  }
}

export default async function handler(req, res) {
  const url = new URL(req.url, BASE_URL);
  try {
    if (url.pathname === '/api/status') {
      const session = readSession(req);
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
      const secure = BASE_URL.startsWith('https') ? '; Secure' : '';
      const target = `https://hevy.com/oauth/authorize?client_id=${encodeURIComponent(CLIENT_ID)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${state}`;
      return send(res, 302, '', {
        location: target,
        'set-cookie': `ia_state=${seal({ state, at: Date.now() })}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600${secure}`,
      });
    }
    if (url.pathname === '/oauth/callback') {
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code');
      const pending = unseal(cookies(req).ia_state || '');
      if (!pending || pending.state !== state || Date.now() - pending.at > 10 * 60000 || !code) {
        return send(res, 302, '', { location: '/?error=oauth' });
      }
      const data = await tokenRequest({ grant_type: 'authorization_code', code });
      const session = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Date.now() + data.expires_in * 1000,
        userId: data.user_id,
        username: data.username,
        profilePic: data.profile_pic,
      };
      return send(res, 302, '', {
        location: '/',
        'set-cookie': [sessionCookie(session), 'ia_state=; HttpOnly; Path=/; Max-Age=0'],
      });
    }
    if (url.pathname === '/auth/logout') {
      return send(res, 302, '', { location: '/', 'set-cookie': 'ia_session=; HttpOnly; Path=/; Max-Age=0' });
    }
    if (url.pathname === '/hevy-webhook' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      const expected = `sha256=${createHmac('sha256', CLIENT_SECRET).update(raw).digest('hex')}`;
      const received = req.headers['hevy-signature'] || '';
      const ok = received.length === expected.length
        && timingSafeEqual(Buffer.from(received), Buffer.from(expected));
      return send(res, ok ? 200 : 401, ok ? 'ok' : 'bad signature');
    }

    const filePath = url.pathname === '/' ? '/index.html' : url.pathname;
    const safe = normalize(filePath).replace(/^(\.\.[/\\])+/, '');
    const data = await readFile(join(PUBLIC_DIR, safe));
    return send(res, 200, data, { 'content-type': MIME[extname(safe)] || 'application/octet-stream' });
  } catch {
    return send(res, 404, 'Not found');
  }
}
