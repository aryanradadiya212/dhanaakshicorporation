import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/create-app.js';
import { environment, OWNER } from './fixture.js';

async function fixture(t, vercel = false, overrides = {}) {
  const env = environment();
  const config = { ready: true, vercel, ownerEmail: OWNER, supabaseUrl: 'https://storage.example.test', ...overrides };
  const app = createApp({ config, db: env.DB, bucket: env.BUCKET, verifyPassword: async (email,password) =>
    password === 'test-only-login' ? { email, id: 'auth-' + email } : null });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await env.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const origin = config.siteUrl || (vercel ? base.replace('http:','https:') : base);
  const call = (path,opts) => fetch(base+path,{ redirect:'manual',...opts });
  const login = (email=OWNER,password='test-only-login',headers={}) => call('/admin/login',{
    method:'POST', headers:{ origin,...headers }, body:new URLSearchParams({email,password}),
  });
  return { call, login, origin, env };
}

test('public site, protected admin, authenticated saves, previews and publication over HTTP',async t => {
  const {call,login,origin}=await fixture(t);
  const home=await call('/');
  assert.equal(home.status,200);
  const initial=await home.text();
  assert.match(initial,/Dhanaakshi Corporation/);
  assert.doesNotMatch(initial,/class="utility"|utility-inner/);
  for(const asset of ['/assets/base.css','/assets/site.js','/assets/logo-white.png'])assert.equal((await call(asset)).status,200);
  assert.equal((await call('/admin')).headers.get('location'),'/admin/login');
  assert.match(await (await call('/admin/login')).text(),/Sign in to manage the website/);
  const spoof=await call('/api/admin/state',{headers:{'oai-authenticated-user-email':OWNER,'oai-authenticated-user-id':'spoof'}});
  assert.equal(spoof.status,401);
  assert.equal((await login(OWNER,'incorrect')).status,401);
  assert.equal((await login('another@example.test')).status,401);
  assert.equal((await login(OWNER,'test-only-login',{origin:'https://other.example.test'})).status,403);
  const response=await login();
  assert.equal(response.status,303);
  assert.equal(response.headers.get('location'),'/admin');
  assert.match(response.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const admin=await call('/admin',{headers:{cookie}});
  assert.equal(admin.status,200);
  assert.match(admin.headers.get('content-security-policy'),/connect-src 'self' https:\/\/storage\.example\.test;/);
  assert.equal((await call('/admin/assets/admin.js',{headers:{cookie}})).status,200);
  assert.equal((await call('/admin/assets/admin.js')).status,302);
  const state=await (await call('/api/admin/state',{headers:{cookie}})).json();
  assert.equal(state.user.role,'owner');
  state.draft.pages.home.title='Portable deployment draft';
  const headers={cookie,origin,'content-type':'application/json'};
  const payload={draftRevision:state.meta.draftRevision,content:state.draft};
  assert.equal((await call('/api/admin/draft',{method:'PUT',headers:{...headers,origin:'https://other.example.test'},body:JSON.stringify(payload)})).status,403);
  const saved=await call('/api/admin/draft',{method:'PUT',headers,body:JSON.stringify(payload)});
  assert.equal(saved.status,200);
  const next=await saved.json();
  assert.doesNotMatch(await (await call('/')).text(),/Portable deployment draft/);
  assert.match(await (await call('/admin/preview/',{headers:{cookie}})).text(),/Portable deployment draft/);
  const publish=await call('/api/admin/publish',{method:'POST',headers,body:JSON.stringify({draftRevision:next.meta.draftRevision})});
  assert.equal(publish.status,200);
  assert.match(await (await call('/')).text(),/Portable deployment draft/);
  assert.equal((await call('/admin/logout',{method:'POST',headers:{cookie,origin}})).status,303);
  assert.equal((await call('/api/admin/state',{headers:{cookie}})).status,401);
});

test('production cookie is host-only and secure and failed attempts are throttled',async t => {
  const {login}=await fixture(t,true);
  const response=await login();
  assert.match(response.headers.get('set-cookie'),/^__Host-dc_admin=/);
  assert.match(response.headers.get('set-cookie'),/;\s*Secure/);
  for(let i=0;i<12;i++)assert.equal((await login('bad@example.test','incorrect')).status,401);
  assert.equal((await login('bad@example.test','incorrect')).status,429);
});

test('large uploads send only upload metadata to Vercel, then serve the validated file',async t => {
  const {call,login,origin,env}=await fixture(t);
  const cookie=(await login()).headers.get('set-cookie').split(';')[0];
  const headers={cookie,origin,'content-type':'application/json'};
  const file=Buffer.alloc(7*1024*1024);
  file.write('%PDF-1.7');
  const init=await call('/api/admin/media/upload',{method:'POST',headers,body:JSON.stringify({name:'Deployment check.pdf',size:file.length,type:'application/pdf'})});
  assert.equal(init.status,200);
  const {ticket,url}=await init.json();
  assert.match(url,/\/incoming\//);
  env.BUCKET.files.set('incoming/'+ticket,new Blob([file],{type:'application/pdf'}));
  const finish=await call('/api/admin/media/upload',{method:'PUT',headers,body:JSON.stringify({ticket})});
  assert.equal(finish.status,201);
  const media=await finish.json();
  assert.equal(media.size,file.length);
  assert.equal((await call('/media/'+media.id)).status,404);
  const download=await call('/admin/media/'+media.id,{headers:{cookie}});
  assert.equal(download.status,200);
  assert.match(download.headers.get('content-disposition'),/attachment/);
  assert.equal((await download.arrayBuffer()).byteLength,file.length);
  assert.equal((await call('/api/admin/media/upload',{method:'PUT',headers,body:JSON.stringify({ticket})})).status,409);
});

test('configured HTTPS origin works behind a hosting proxy without trusting spoofed identity',async t => {
  const {call,login}=await fixture(t,false,{siteUrl:'https://civil.example.test'});
  const response=await login();
  assert.equal(response.status,303);
  assert.match(response.headers.get('set-cookie'),/^__Host-dc_admin=/);
  assert.match(response.headers.get('set-cookie'),/; Secure/);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/admin',{headers:{cookie}})).status,200);
  const spoof=await call('/api/admin/state',{headers:{'oai-authenticated-user-email':OWNER,'oai-authenticated-user-id':'spoof'}});
  assert.equal(spoof.status,401);
  const cross=await call('/admin/logout',{method:'POST',headers:{cookie,origin:'https://unrelated.example.test'}});
  assert.equal(cross.status,403);
});
