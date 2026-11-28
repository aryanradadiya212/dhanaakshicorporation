import express from 'express';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import worker from '../cms/worker.js';
import { Store } from '../cms/store.js';
import { loginPage } from './login.js';
import { clientIp, endSession, newSession, permitLogin, sessionUser } from './session.js';

const assetPath = fileURLToPath(new URL('../public/assets/', import.meta.url));
const noStore = 'private, no-store';
const loginCsp = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
function address(req, config) {
  const host = req.headers.host;
  if (!host || !/^(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d{1,5})?$/i.test(host)) return null;
  const target = req.originalUrl;
  if (!target?.startsWith('/') || target.startsWith('//') || /[\\\r\n]/.test(target)) return null;
  try { return new URL(target, config.siteUrl || (config.vercel || req.socket.encrypted ? 'https://' : 'http://') + host); }
  catch { return null; }
}
function sameOrigin(req, url) {
  return req.headers.origin === url.origin && req.headers['sec-fetch-site'] !== 'cross-site';
}
function showLogin(res, status, options) {
  return res.status(status).set({
    'Content-Security-Policy': loginCsp, 'Cache-Control': noStore, 'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin',
  }).type('html').send(loginPage(options));
}
function forward(req, url) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || name.startsWith('oai-authenticated-user-')) continue;
    headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  const opts = { method: req.method, headers };
  if (!['GET','HEAD'].includes(req.method)) {
    if (req.readableEnded && req.body !== undefined) {
      opts.body = Buffer.isBuffer(req.body) || typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      headers.delete('content-length');
    } else {
      opts.body = Readable.toWeb(req);
      opts.duplex = 'half';
    }
  }
  return new Request(url, opts);
}
async function send(res, result) {
  res.status(result.status);
  for (const [name, value] of result.headers) res.set(name, value);
  if (!result.body) return res.end();
  await pipeline(Readable.fromWeb(result.body), res);
}

export function createApp({ config, db, bucket, verifyPassword, app = express() }) {
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('case sensitive routing', true);
  app.use('/assets', express.static(assetPath, {
    index: false, dotfiles: 'deny', maxAge: '5m', redirect: false,
    setHeaders(res, name) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (name.endsWith('.pdf')) res.setHeader('Content-Disposition', 'attachment');
    },
  }));
  app.get('/admin/login', async (req,res) => {
    const url = address(req, config);
    if (!url) return res.sendStatus(400);
    if (!config.ready) return showLogin(res, 503, { setup: true });
    if (await sessionUser(db, req, url.protocol === 'https:')) {
      return res.set('Cache-Control',noStore).redirect(303, '/admin');
    }
    return showLogin(res, 200, {});
  });
  app.post('/admin/login', express.urlencoded({ extended: false, limit: '8kb', parameterLimit: 8 }), async (req,res) => {
    const url = address(req, config);
    if (!url || !sameOrigin(req, url)) return showLogin(res, 403, { error: 'Sign in from this website.' });
    if (!config.ready) return showLogin(res, 503, { setup: true });
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body?.password;
    const denied = { error: 'Sign-in failed. Check your email, password and Admin access.' };
    if (email.length > 180 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email) || typeof password !== 'string' || !password || password.length > 1024) {
      return showLogin(res, 401, denied);
    }
    if (!await permitLogin(db, email, clientIp(req,config.vercel))) {
      return showLogin(res, 429, {error:'Too many sign-in attempts. Try again in 15 minutes.'});
    }
    const user = await verifyPassword(email,password);
    if (!user || !await Store.actor(null,{ DB:db, CMS_OWNER_EMAIL:config.ownerEmail, authenticatedUser:user })) {
      return showLogin(res, 401, denied);
    }
    const secure = url.protocol === 'https:';
    await endSession(db, req, secure);
    return res.set('Cache-Control',noStore).set('Set-Cookie',await newSession(db,user,secure)).redirect(303,'/admin');
  });
  app.post('/admin/logout', async (req,res) => {
    const url = address(req, config);
    if (!url || !sameOrigin(req,url)) return showLogin(res, 403, {error:'Sign out from this website.'});
    return res.set('Cache-Control',noStore).set('Set-Cookie',await endSession(db,req,url.protocol === 'https:')).redirect(303,'/');
  });
  app.use(async (req,res) => {
    const url = address(req,config);
    if (!url) return res.sendStatus(400);
    const path = url.pathname;
    const protectedRoute = path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
    const user = protectedRoute ? await sessionUser(db,req,url.protocol === 'https:') : null;
    const env = {
      DB:db, BUCKET:bucket, CMS_OWNER_EMAIL:config.ownerEmail, authenticatedUser:user,
      GOOGLE_MAPS_API_KEY:config.googleMapsKey, MEDIA_ORIGIN:config.ready ? config.supabaseUrl : '',
    };
    await send(res, await worker.fetch(forward(req,url),env));
  });
  app.use((error,req,res,_next) => {
    if (res.headersSent) return res.destroy();
    console.error('Dhanaakshi request failed:',error?.name || 'Error',String(error?.code || '').slice(0,30));
    const status = error.status === 413 ? 413 : 503;
    if (req.path?.startsWith('/api/')) {
      return res.status(status).set('Cache-Control',noStore).json({ error: 'The request could not be completed.', code: 'SERVER_ERROR' });
    }
    if (req.path?.startsWith('/admin')) return showLogin(res,status,{error:'Admin is temporarily unavailable. Check the database setup and try again.'});
    return res.status(status).set('Cache-Control',noStore).type('text').send('Website temporarily unavailable. Please try again.');
  });
  return app;
}
