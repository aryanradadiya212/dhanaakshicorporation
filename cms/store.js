import { Model } from './model.js';
import { SEED, ORIGINAL_PROJECT_PINS, ORIGINAL_LOCATIONS } from './content.js';

export const Store = (() => {
  const { Problem, builtins, cleanContent, cleanEmail } = Model;
  const now = () => new Date().toISOString();
  const q = (db,sql,...values)=>db.prepare(sql).bind(...values);
  const owner = env => String(env.CMS_OWNER_EMAIL||'').trim().toLowerCase();
  const identity = (_request,env) => env.authenticatedUser || null;
  async function actor(request,env) {
    const user=identity(request,env);
    if(!user)return null;
    if(!owner(env))throw new Problem('Admin access is not configured.',503,'SETUP');
    if(user.email===owner(env))return {...user,role:'owner'};
    const row=await q(env.DB,'SELECT role FROM cms_users WHERE email=?',user.email).first();
    return row?{...user,role:row.role}:null;
  }
  function ownerOnly(user){
    if(user.role!=='owner')throw new Problem('Only the site owner can do this.',403,'FORBIDDEN');
  }
  const canPublish = user => user.role==='owner'||user.role==='publisher';
  const noConflict = () => new Problem('This draft has changed in another tab or session. Reload before saving.',409,'REVISION_CONFLICT');
  const event = (db,user,action,detail) => q(db,
    'INSERT INTO cms_events (created_at,actor_email,action,detail) VALUES (?,?,?,?)',now(),user.email,action,detail);
  const eventIfChanged = (db,user,action,detail) => event(db,user,action,detail).ifPreviousChanged();
  const decode=raw=>Model.hydrateContent(JSON.parse(raw));
  const stable=value=>JSON.stringify(value,(_key,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
  const equivalent=(a,b)=>stable(decode(a))===stable(decode(b));
  const hasChanges=s=>s.draft_json!==s.published_json&&!equivalent(s.draft_json,s.published_json);
  let seedJson;
  function seed(){
    seedJson??=JSON.stringify(cleanContent(SEED));return seedJson;
  }
  async function ensureState(db) {
    const t=now(), s=seed();
    await db.batch([
      q(db,'INSERT INTO cms_state (id,draft_json,published_json,draft_revision,release_id,draft_updated_at,published_at) VALUES (1,?,?,1,0,?,?) ON CONFLICT(id) DO NOTHING',s,s,t,t),
      q(db,'INSERT INTO cms_releases (release_id,draft_revision,content_json,published_at,actor_email,note) SELECT 0,1,published_json,published_at,?,? FROM cms_state WHERE id=1 AND release_id=0 ON CONFLICT(release_id) DO NOTHING','System','Original website content'),
    ]);
  }
  async function row(db) {
    let state=await q(db,'SELECT * FROM cms_state WHERE id=1').first();
    if(!state){await ensureState(db);state=await q(db,'SELECT * FROM cms_state WHERE id=1').first();}
    return state;
  }
  async function published(db) {
    if(!db)return JSON.parse(seed());
    const state=await q(db,'SELECT published_json FROM cms_state WHERE id=1').first();
    return state?decode(state.published_json):JSON.parse(seed());
  }
  async function review(db,user,revision){
    await q(db,'INSERT INTO cms_reviews (actor_id,draft_revision,reviewed_at) VALUES (?,?,?) ON CONFLICT(actor_id) DO UPDATE SET draft_revision=excluded.draft_revision, reviewed_at=excluded.reviewed_at WHERE excluded.draft_revision >= cms_reviews.draft_revision',user.id,revision,now()).run();
  }
  const publicMedia = x=>({id:x.id,name:x.name,type:x.mime_type,size:x.size,archived:!!x.archived,createdAt:x.created_at});
  async function media(db){
    const rows=await q(db,'SELECT * FROM cms_media ORDER BY created_at DESC').all();
    return [...Object.values(builtins).map(x=>({...x,builtin:true,archived:false})),...rows.results.map(publicMedia)];
  }
  async function meta(db,user,s){
    const r=await q(db,'SELECT draft_revision,reviewed_at FROM cms_reviews WHERE actor_id=?',user.id).first();
    return {draftRevision:s.draft_revision,release:s.release_id,draftUpdatedAt:s.draft_updated_at,publishedAt:s.published_at,
      hasChanges:hasChanges(s),reviewed:r?.draft_revision===s.draft_revision,reviewedAt:r?.reviewed_at||null};
  }
  async function state(db,user) {
    const s=await row(db);
    const [assets,info]=await Promise.all([media(db),meta(db,user,s)]);
    const live=decode(s.published_json);
    return {draft:decode(s.draft_json),media:assets,meta:info,originalPins:Object.fromEntries(Object.entries(ORIGINAL_PROJECT_PINS).map(([id,keys])=>[id,keys.map(key=>ORIGINAL_LOCATIONS[key]).filter(pin=>Number.isFinite(pin?.lat))])),user:{email:user.email,role:user.role,canPublish:canPublish(user)},
      publishedKeys:Object.fromEntries(['services','projects','gallery','documents','updates','clients','team','machinery','values'].map(key=>[key,live[key].filter(x=>x.visible).map(x=>x.id)]))};
  }
  async function save(db,user,input,action='Draft saved',detail='Website content updated') {
    const { draftRevision, content }=input||{};
    const s=await row(db);
    if(!Number.isInteger(draftRevision)||draftRevision!==s.draft_revision)throw noConflict();
    const next=cleanContent(content,await media(db));
    if(user.role!=='owner'){
      const previous=JSON.parse(s.draft_json);
      for(const key of ['projects','services','gallery','documents','updates','team','machinery','clients','values']){
        const ids=new Set(next[key].map(x=>x.id));
        if(previous[key].some(x=>!ids.has(x.id)))throw new Problem('Only the owner can remove a saved record. You can hide it in the draft.',403,'FORBIDDEN');
      }
    }
    const saved=JSON.stringify(next);
    if(saved===s.draft_json||equivalent(saved,s.draft_json))return meta(db,user,s);
    const result=await db.batch([
      q(db,'UPDATE cms_state SET draft_json=?, draft_revision=draft_revision+1, draft_updated_at=? WHERE id=1 AND draft_revision=?',saved,now(),draftRevision),
      eventIfChanged(db,user,action,detail),
    ]);
    if(result[0].meta.changes!==1)throw noConflict();
    return meta(db,user,await row(db));
  }
  async function publish(db,user,input) {
    if(!canPublish(user))throw new Problem('Your role can save drafts but cannot publish.',403,'FORBIDDEN');
    const s=await row(db);
    if(input?.draftRevision!==s.draft_revision)throw noConflict();
    if(!hasChanges(s))throw new Problem('There are no draft changes to publish.',409,'NOTHING_TO_PUBLISH');
    const seen=await meta(db,user,s);
    if(!seen.reviewed)throw new Problem('Open the preview for this draft before publishing.',409,'PREVIEW_REQUIRED');
    const note=typeof input.note==='string'?input.note.trim().slice(0,180):'';
    const result=await db.batch([
      q(db,'UPDATE cms_state SET published_json=draft_json, release_id=release_id+1, published_at=? WHERE id=1 AND draft_revision=? AND release_id=? AND published_json<>draft_json AND EXISTS (SELECT 1 FROM cms_reviews WHERE actor_id=? AND draft_revision=?)',now(),s.draft_revision,s.release_id,user.id,s.draft_revision),
      q(db,'INSERT INTO cms_releases (release_id,draft_revision,content_json,published_at,actor_email,note) SELECT release_id,draft_revision,published_json,published_at,?,? FROM cms_state WHERE id=1',user.email,note||'Published website content').ifPreviousChanged(),
      eventIfChanged(db,user,'Release published','Release '+(s.release_id+1)),
    ]);
    if(result[0].meta.changes!==1)throw noConflict();
    return state(db,user);
  }
  async function history(db) {
    const [releases,events]=await db.batch([
      q(db,'SELECT release_id,draft_revision,published_at,actor_email,note FROM cms_releases ORDER BY release_id DESC LIMIT 60'),
      q(db,'SELECT id,created_at,actor_email,action,detail FROM cms_events ORDER BY id DESC LIMIT 150'),
    ]);
    return {releases:releases.results,events:events.results};
  }
  async function restore(db,user,input) {
    ownerOnly(user);
    let content,detail;
    if(input?.backup){
      if(input.backup.format!=='dhanaakshi-cms'||input.backup.version!==1)throw new Problem('Choose a Dhanaakshi website JSON backup.');
      content=input.backup.content;detail='Imported a website content backup';
    }else if(Number.isInteger(input?.release)&&input.release>=0){
      const old=await q(db,'SELECT content_json FROM cms_releases WHERE release_id=?',input.release).first();
      if(!old)throw new Problem('That release was not found.',404,'NOT_FOUND');
      content=JSON.parse(old.content_json);detail='Restored release '+input.release+' as a draft';
    }else throw new Problem('Choose a release or a backup.');
    await save(db,user,{draftRevision:input.draftRevision,content},'Draft restored',detail);
    return state(db,user);
  }
  async function roles(db,env,user) {
    ownerOnly(user);
    const r=await q(db,'SELECT email,role,added_at FROM cms_users ORDER BY email').all();
    return [{email:owner(env),role:'owner'},...r.results];
  }
  async function roleChange(db,env,user,input) {
    ownerOnly(user);
    const email=cleanEmail(input?.email,'User email');
    if(email===owner(env))throw new Problem('The owner’s access cannot be changed here.');
    if(input.role==='remove'){
      await db.batch([q(db,'DELETE FROM cms_users WHERE email=?',email),eventIfChanged(db,user,'User access removed',email)]);
    }else{
      if(!['editor','publisher'].includes(input.role))throw new Problem('Choose Editor or Publisher.');
      await db.batch([q(db,'INSERT INTO cms_users (email,role,added_at) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role',email,input.role,now()),event(db,user,'User access updated',email+' · '+input.role)]);
    }
    return roles(db,env,user);
  }
  async function limitedBody(request,max) {
    const count=Number(request.headers.get('content-length')||0);
    if(count>max)throw new Problem('The file or request is too large.',413,'SIZE_LIMIT');
    if(!request.body)throw new Problem('This request is empty.',400,'EMPTY');
    const reader=request.body.getReader(), chunks=[];
    let n=0;
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        n+=value.byteLength;
        if(n>max){await reader.cancel();throw new Problem('The file or request is too large.',413,'SIZE_LIMIT');}
        chunks.push(value);
      }
    }finally{reader.releaseLock();}
    const result=new Uint8Array(n);
    let offset=0;
    for(const c of chunks){result.set(c,offset);offset+=c.byteLength;}
    return result;
  }
  async function jsonBody(request,max=1048576){
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw new Problem('Expected a JSON request.',415,'CONTENT_TYPE');
    const bytes=await limitedBody(request,max);
    try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
    catch{throw new Problem('Invalid JSON request.',400,'INVALID_JSON');}
  }
  const typeRules={
    'image/jpeg': {size:8*1024*1024, ext:'.jpg', check:a=>a[0]===255&&a[1]===216&&a[2]===255},
    'image/png': {size:8*1024*1024, ext:'.png', check:a=>[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v)},
    'image/webp': {size:8*1024*1024, ext:'.webp', check:a=>String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP'},
    'application/pdf': {size:16*1024*1024, ext:'.pdf', check:a=>String.fromCharCode(...a.slice(0,5))==='%PDF-'},
  };
  function mediaType(type){
    if(typeof type!=='string'||!Object.hasOwn(typeRules,type))throw new Problem('Upload JPG, PNG, WebP or PDF files.',415,'FILE_TYPE');
    return typeRules[type];
  }
  function mediaName(name,rule){
    return String(typeof name==='string'?name:'').replace(/[\u0000-\u001f\u007f\\/]/g,' ').trim().slice(0,140)||'upload'+rule.ext;
  }
  async function recordMedia(db,user,{id,name,mime_type,size}){
    const created_at=now();
    await row(db);
    await db.transaction(async tx=>{
      await q(tx,'SELECT id FROM cms_state WHERE id=1 FOR UPDATE').first();
      const count=await q(tx,'SELECT COUNT(*)::int AS total FROM cms_media').first();
      if(count.total>=350)throw new Problem('The library has reached its 350-file limit.',409,'MEDIA_LIMIT');
      const saved=await q(tx,'INSERT INTO cms_media (id,name,mime_type,size,created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING',id,name,mime_type,size,created_at).run();
      if(saved.meta.changes!==1)throw new Problem('This file ID already exists. Existing files cannot be overwritten.',409,'MEDIA_EXISTS');
      await event(tx,user,'Media uploaded',name).run();
    });
    return publicMedia({id,name,mime_type,size,created_at,archived:0});
  }
  async function archive(db,user,input){
    ownerOnly(user);
    if(typeof input?.id!=='string'||!Model.uploadPattern.test(input.id)||typeof input.archived!=='boolean')throw new Problem('Select an uploaded file.');
    const m=await mediaRecord(db,input.id);
    if(!m)throw new Problem('File not found.',404,'NOT_FOUND');
    await db.batch([q(db,'UPDATE cms_media SET archived=? WHERE id=?',Number(input.archived),input.id),event(db,user,input.archived?'Media archived':'Media restored',m.name)]);
    return media(db);
  }
  const mediaRecord=(db,id)=>q(db,'SELECT * FROM cms_media WHERE id=?',id).first();
  return {identity, actor, ownerOnly, decode, canPublish, row, published, review, state, meta, save, publish, history, restore, roles, roleChange, archive, mediaRecord, mediaType, mediaName, recordMedia, jsonBody, seed};
})();
