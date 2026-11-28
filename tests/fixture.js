import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { database } from '../server/database.js';

export const OWNER = 'cms-owner@example.test';
export const EDITOR = 'cms-editor@example.test';
export const PUBLISHER = 'cms-publisher@example.test';
const sql = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
export function environment() {
  const pg = new PGlite();
  const ready = pg.exec(sql);
  function wrap(client, root = false) {
    return {
      async query(statement, args) {
        await ready;
        const result = await client.query(statement,args);
        return { rows: result.rows, count: result.affectedRows ?? result.rows.length };
      },
      async transaction(fn) {
        await ready;
        if (!root) throw new Error('Nested transaction not expected in these tests.');
        return client.transaction(tx => fn(wrap(tx)));
      },
    };
  }
  const files = new Map();
  return {
    DB: database(wrap(pg,true)),
    BUCKET: {
      files,
      async signUpload(path) { return 'https://storage.example.test/storage/v1/object/upload/sign/dhanaakshi-media/' + path + '?token=test-only'; },
      async download(path) { return files.get(path) || null; },
      async head(path) { return files.has(path) ? {} : null; },
      async put(path,file) {
        if (files.has(path)) throw Object.assign(new Error('Duplicate'), {conflict:true});
        files.set(path,file);
      },
      async remove(paths) { for (const path of paths) files.delete(path); },
    },
    CMS_OWNER_EMAIL: OWNER,
    close: () => pg.close(),
  };
}
