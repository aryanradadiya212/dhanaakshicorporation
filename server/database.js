import { Pool } from 'pg';
import { readFileSync } from 'node:fs';
import { getCACertificates } from 'node:tls';

const tablePosition = /\b(?:from|into|update|join)\s+((?:cms_)[a-z_]+)\b/gi;

// Only application-owned SQL strings reach this function. All data uses bound parameters.
function compile(sql, args) {
  let index = 0;
  const statement = sql.replace(tablePosition, (match, table) => match.slice(0, -table.length) + 'dc_hostinger_cms.' + table)
    .replace(/\?/g, () => '$' + ++index);
  if (index !== args.length) throw new Error('SQL parameter count mismatch.');
  return statement;
}

export function database(driver) {
  class Query {
    constructor(sql, args = [], conditional = false) {
      this.sql = sql;
      this.args = args;
      this.conditional = conditional;
    }
    bind(...args) { return new Query(this.sql, args, this.conditional); }
    ifPreviousChanged() { return new Query(this.sql, this.args, true); }
    async execute(client = driver) {
      const result = await client.query(compile(this.sql, this.args), this.args);
      return { results: result.rows, meta: { changes: result.count } };
    }
    async first() { return (await this.execute()).results[0] ?? null; }
    async all() { return this.execute(); }
    async run() { return this.execute(); }
  }
  return {
    prepare: sql => new Query(sql),
    async batch(statements) {
      return driver.transaction(async client => {
        const out = [];
        for (const statement of statements) {
          if (statement.conditional && out.at(-1)?.meta.changes !== 1) {
            out.push({ results: [], meta: { changes: 0 } });
          } else out.push(await statement.execute(client));
        }
        return out;
      });
    },
    transaction(fn) { return driver.transaction(client => fn(database(client))); },
  };
}

// Preserve correctly encoded credentials and repair a bare percent in a pasted password.
export function normalizePostgresUri(connectionString) {
  const url = new URL(connectionString);
  const password = url.password;
  try { decodeURIComponent(password); return connectionString; } catch (error) {
    if (!(error instanceof URIError)) throw error;
  }
  let encoded = '';
  for (let i = 0; i < password.length;) {
    if (password[i] !== '%') { encoded += password[i++]; continue; }
    let valid = false;
    // A UTF-8 character can occupy up to four percent-encoded bytes.
    for (let n = 1; n <= 4; n++) {
      const end = i + n * 3, part = password.slice(i, end);
      if (part.length !== n * 3 || !/^(?:%[0-9A-Fa-f]{2})+$/.test(part)) break;
      try {
        decodeURIComponent(part);
        encoded += part;
        i = end;
        valid = true;
        break;
      } catch {}
    }
    if (!valid) { encoded += '%25'; i++; }
  }
  url.password = encoded;
  return url.href;
}

export function usesSupabaseCA(connectionString) {
  return /^(?:db\.[a-z0-9-]+\.supabase\.co|[a-z0-9-]+\.pooler\.supabase\.com)$/i.test(new URL(connectionString).hostname);
}

function connectPostgres(connectionString) {
  const url = new URL(normalizePostgresUri(connectionString));
  const ssl = { rejectUnauthorized: true };
  if (usesSupabaseCA(url.href)) {
    const ca = readFileSync(new URL('./supabase-ca.pem', import.meta.url), 'utf8');
    ssl.ca = [...getCACertificates('default'), ca];
  }
  // pg's URI TLS settings would otherwise replace the verified TLS configuration.
  for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'sslnegotiation']) {
    url.searchParams.delete(key);
  }
  // The shared Supabase transaction pooler needs sequential, unnamed queries.
  const pool = new Pool({
    connectionString: url.href,
    max: 1,
    ssl,
    connectionTimeoutMillis: 5_000,
    query_timeout: 8_000,
    idleTimeoutMillis: 5_000,
    maxLifetimeSeconds: 300,
    allowExitOnIdle: true,
  });
  pool.on('error', error => {
    const code = String(error?.code || '');
    console.warn('DC_ADMIN_DATABASE_IDLE_CONNECTION', /^[A-Z0-9_]{1,30}$/.test(code) ? code : '');
  });
  return pool;
}

export async function verifyPostgres(connectionString) {
  const pool = connectPostgres(connectionString);
  const db = pooledDatabase(pool);
  try {
    // Exercise the Admin startup reads and transaction checkout without writing live data.
    await db.transaction(async tx => {
      await tx.prepare('SET TRANSACTION READ ONLY').run();
      await tx.prepare('SELECT actor_id,email FROM cms_sessions WHERE token_hash=? AND expires_at>?')
        .bind('0'.repeat(64), Date.now()).first();
    });
    await Promise.all([
      db.prepare('SELECT draft_json,published_json FROM cms_state WHERE id=1').first(),
      db.prepare('SELECT id FROM cms_media ORDER BY created_at DESC LIMIT 1').first(),
      db.prepare('SELECT draft_revision FROM cms_reviews WHERE actor_id=?').bind('build-check').first(),
    ]);
  } finally {
    await pool.end();
  }
}

export function pooledDatabase(pool) {
  const query = client => async (statement, args) => {
    const result = await client.query(statement, args);
    return { rows: result.rows, count: result.rowCount ?? result.rows.length };
  };
  return database({
    query: query(pool),
    async transaction(fn) {
      const client = await pool.connect();
      let committed = false;
      try {
        await client.query('BEGIN');
        const result = await fn({ query: query(client) });
        await client.query('COMMIT');
        committed = true;
        return result;
      } finally {
        // Drop a failed client so a timed-out or aborted transaction cannot poison later requests.
        client.release(!committed);
      }
    },
  });
}

export function postgresDatabase(connectionString) {
  return pooledDatabase(connectPostgres(connectionString));
}
