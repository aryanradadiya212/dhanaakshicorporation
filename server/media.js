import { randomUUID } from 'node:crypto';
import { Model } from '../cms/model.js';
import { Store } from '../cms/store.js';

const { Problem, uploadPattern } = Model;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);
const ttl = 2 * 60 * 60 * 1000 + 60 * 1000;
const incoming = ticket => 'incoming/' + ticket;
const finalPath = id => 'cms/' + id;

function existingId(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return null;
  if (uploadPattern.test(s)) return s;
  try {
    const path = new URL(s, 'https://media-id.invalid').pathname;
    const id = /^\/(?:admin\/)?media\/([^/]+)\/?$/.exec(path)?.[1];
    if (uploadPattern.test(id || '')) return id;
  } catch {}
  throw new Problem('Paste the original Media Library file link or its file ID.');
}

export async function prepareUpload(env, user, data) {
  const db = env.DB;
  const rule = Store.mediaType(data?.type);
  if (!Number.isInteger(data?.size) || data.size < 16 || data.size > rule.size) {
    throw new Problem('Check the file size. Images can be up to 8 MB and PDFs up to 16 MB.', 413, 'SIZE_LIMIT');
  }
  const fromOld = existingId(data?.originalFile);
  if (fromOld) Store.ownerOnly(user);
  const ticket = randomUUID();
  const id = fromOld || randomUUID();
  const now = Date.now();
  await Store.row(db);
  await db.transaction(async tx => {
    await q(tx, 'SELECT id FROM cms_state WHERE id=1 FOR UPDATE').first();
    if (fromOld && await Store.mediaRecord(tx, id)) throw new Problem('This file ID already exists.', 409, 'MEDIA_EXISTS');
    const count = await q(tx, 'SELECT COUNT(*)::int AS total FROM cms_media').first();
    if (count.total >= 350) throw new Problem('The library has reached its 350-file limit.', 409, 'MEDIA_LIMIT');
    const pending = await q(tx, "SELECT COUNT(*)::int AS total FROM cms_uploads WHERE actor_id=? AND expires_at>? AND state<>'complete'", user.id, now).first();
    if (pending.total >= 8) throw new Problem('Too many unfinished uploads. Try again later.', 429, 'UPLOAD_LIMIT');
    await q(tx, 'INSERT INTO cms_uploads (ticket,media_id,actor_id,name,mime_type,size,expires_at) VALUES (?,?,?,?,?,?,?)',
      ticket, id, user.id, Store.mediaName(data.name, rule), data.type, data.size, now + ttl).run();
  });
  try {
    // The upload ticket only writes to the temporary key, never to a published object.
    const url = await env.BUCKET.signUpload(incoming(ticket));
    const expired = (await q(db, 'SELECT ticket FROM cms_uploads WHERE expires_at<=? LIMIT 35', now).all()).results;
    if (expired.length) {
      try {
        await env.BUCKET.remove(expired.map(x => incoming(x.ticket)));
        await db.batch(expired.map(x => q(db, 'DELETE FROM cms_uploads WHERE ticket=? AND expires_at<=?', x.ticket, now)));
      } catch {}
    }
    return { ticket, url };
  } catch (error) {
    await q(db, 'DELETE FROM cms_uploads WHERE ticket=?', ticket).run();
    throw error;
  }
}

export async function finishUpload(env, user, data) {
  const ticket = data?.ticket;
  if (typeof ticket !== 'string' || !uploadPattern.test(ticket)) throw new Problem('Choose a valid upload.');
  const db = env.DB;
  const pending = await q(db,
    "UPDATE cms_uploads SET state='processing' WHERE ticket=? AND actor_id=? AND expires_at>? AND state='pending' RETURNING *",
    ticket, user.id, Date.now()).first();
  if (!pending) throw new Problem('The upload has expired or was already processed. Choose the file again.', 409, 'UPLOAD_EXPIRED');
  const key = incoming(ticket), dest = finalPath(pending.media_id);
  let savedObject = false;
  let savedRecord = false;
  try {
    const blob = await env.BUCKET.download(key);
    if (!blob) throw new Problem('The file has not reached storage. Upload it again.', 409, 'UPLOAD_MISSING');
    const rule = Store.mediaType(pending.mime_type);
    const signature = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    if (blob.size !== pending.size || blob.size < 16 || blob.size > rule.size || !rule.check(signature)) {
      throw new Problem('This file does not match the selected format or size.', 415, 'FILE_TYPE');
    }
    await env.BUCKET.put(dest, blob, pending.mime_type);
    savedObject = true;
    const media = await Store.recordMedia(db, user, { id: pending.media_id, name: pending.name, mime_type: pending.mime_type, size: pending.size });
    savedRecord = true;
    return media;
  } catch (error) {
    if (savedObject && !savedRecord) {
      // If a database response was interrupted, do not delete a committed file.
      try { if (!await Store.mediaRecord(db, pending.media_id)) await env.BUCKET.remove([dest]); } catch {}
    }
    if (error?.conflict) throw new Problem('A file with this ID already exists.', 409, 'MEDIA_EXISTS');
    throw error;
  } finally {
    try { await env.BUCKET.remove([key]); } catch {}
    try { await q(db, "UPDATE cms_uploads SET state='complete' WHERE ticket=?", ticket).run(); } catch {}
  }
}
