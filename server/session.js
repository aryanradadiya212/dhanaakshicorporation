import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';

const ttl = 8 * 60 * 60 * 1000;
const windowMs = 15 * 60 * 1000;
const sha = value => createHash('sha256').update(value).digest('hex');
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);

export function cookieName(secure) { return secure ? '__Host-dc_admin' : 'dc_admin_local'; }
function cookieToken(req, secure) {
  const raw = String(req.headers.cookie || '');
  if (raw.length > 8192) return null;
  const prefix = cookieName(secure) + '=';
  const value = raw.split(';').map(s => s.trim()).find(s => s.startsWith(prefix))?.slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : null;
}
function cookie(token, secure, age) {
  return cookieName(secure) + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
}
export function clientIp(req, vercel) {
  const forwarded = vercel ? String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
  return isIP(forwarded) ? forwarded : req.socket.remoteAddress || 'unknown';
}
export async function permitLogin(db, email, ip) {
  const now = Date.now();
  const keys = [sha('ip:' + ip), sha('account:' + email)];
  const rate = (await db.batch(keys.map(key => q(db,
    "INSERT INTO cms_login_limits (key_hash,hits,expires_at) VALUES (?,1,?) ON CONFLICT(key_hash) DO UPDATE SET hits=CASE WHEN cms_login_limits.expires_at<=? THEN 1 ELSE LEAST(cms_login_limits.hits+1,10000) END, expires_at=CASE WHEN cms_login_limits.expires_at<=? THEN excluded.expires_at ELSE cms_login_limits.expires_at END RETURNING hits",
    key, now + windowMs, now, now)))).map(x => x.results[0]?.hits ?? 999);
  await q(db, 'DELETE FROM cms_login_limits WHERE expires_at<=?', now).run();
  return rate[0] <= 30 && rate[1] <= 12;
}
export async function newSession(db, user, secure) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  await db.batch([
    q(db, 'DELETE FROM cms_sessions WHERE expires_at<=?', now),
    q(db, 'INSERT INTO cms_sessions (token_hash,actor_id,email,expires_at) VALUES (?,?,?,?)', sha(token), user.id, user.email, now + ttl),
  ]);
  return cookie(token, secure, ttl / 1000);
}
export async function sessionUser(db, req, secure) {
  const token = cookieToken(req, secure);
  if (!db || !token) return null;
  const row = await q(db, 'SELECT actor_id,email FROM cms_sessions WHERE token_hash=? AND expires_at>?', sha(token), Date.now()).first();
  return row ? { id: row.actor_id, email: row.email } : null;
}
export async function endSession(db, req, secure) {
  const token = cookieToken(req, secure);
  if (db && token) await q(db, 'DELETE FROM cms_sessions WHERE token_hash=?', sha(token)).run();
  return cookie('', secure, 0);
}
