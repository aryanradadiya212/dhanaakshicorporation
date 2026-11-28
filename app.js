import express from 'express';
import { readConfig } from './server/config.js';
import { postgresDatabase } from './server/database.js';
import { supabaseServices } from './server/supabase.js';
import { createApp } from './server/create-app.js';

const config = readConfig();
if (!config.ready) console.warn('DC_ADMIN_SETUP_CHECK: ' + config.missing.join(', '));
const provider = config.ready ? supabaseServices(config) : {};
const app = express();
createApp({
  app,
  config,
  db: config.ready ? postgresDatabase(config.databaseUrl) : undefined,
  ...provider,
});

export default app;
