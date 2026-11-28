import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const mustHave=['server.js','app.js','server/config.js','server/database.js','server/supabase-ca.pem',
  'cms/admin.html','cms/admin.js','cms/admin.css','cms/model.js','cms/store.js','cms/visitor.js',
  'content/site-content.json','content/locations-research.json','content/civil-artwork.json',
  'public/assets/logo-white.png','public/assets/site-photo.png','public/assets/Dhanaakshi_Company_Profile.pdf',
  'supabase/setup.sql'];
for(const path of mustHave)await access(root+path);
for(const path of ['package.json','content/site-content.json','content/locations-research.json','content/civil-artwork.json']){
  JSON.parse(await readFile(root+path,'utf8'));
}
for(const path of ['server.js','app.js','cms/admin.js','cms/model.js','cms/store.js','cms/visitor.js']){
  const checked=spawnSync(process.execPath,['--check',root+path],{stdio:'inherit'});
  if(checked.status!==0)process.exit(checked.status||1);
}
await import('../cms/worker.js');
console.log('Package check passed: all public pages, CMS modules, artwork, fonts and profile assets are present.');
