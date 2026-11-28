import { readConfig } from '../server/config.js';
import { verifyPostgres } from '../server/database.js';
import { supabaseServices } from '../server/supabase.js';

const config=readConfig();
if(!config.ready){
  console.log('Missing or invalid environment settings: '+config.missing.join(', '));
  process.exitCode=1;
}else{
  try{
    await verifyPostgres(config.databaseUrl);
    await supabaseServices(config).bucket.verify();
    console.log('Database schema and private upload storage are ready. Sign in at /admin with the configured owner account.');
  }catch(error){
    const code=String(error?.code||'SETUP_NOT_READY');
    console.error('Setup check failed: '+(/^[A-Z0-9_]{1,45}$/.test(code)?code:'SETUP_NOT_READY')+'. Follow the database and storage steps in START_HERE_GUJARATI.txt.');
    process.exitCode=1;
  }
}
