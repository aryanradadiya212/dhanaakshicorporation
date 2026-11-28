import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../cms/worker.js';
import { environment, OWNER, EDITOR, PUBLISHER } from './fixture.js';

const ORIGIN='https://dhanaakshi.example.test';
const png=readFileSync(new URL('../public/assets/site-photo.png',import.meta.url));
const dbs=[];
after(async()=>{for(const close of dbs)await close();});
const make=()=>{
  const env=environment();dbs.push(env.close);
  async function call(path,{actor=OWNER,method='GET',json,body,headers={},origin=ORIGIN}={}){
    const hs=new Headers(headers);
    if(!['GET','HEAD'].includes(method))hs.set('origin',origin);
    if(json!==undefined){hs.set('content-type','application/json');body=JSON.stringify(json);}
    return worker.fetch(new Request(ORIGIN+path,{method,headers:hs,body}),{...env,authenticatedUser:actor?{id:'verified-'+actor,email:actor}:null});
  }
  const req=async(path,options)=>{const res=await call(path,options);return {status:res.status,data:await res.json()};};
  const state=async(actor=OWNER)=>{const r=await req('/api/admin/state',{actor});assert.equal(r.status,200);return r.data;};
  const save=(snapshot,opts={})=>req('/api/admin/draft',{method:'PUT',json:{draftRevision:snapshot.meta.draftRevision,content:snapshot.draft},...opts});
  const publish=(revision,actor=OWNER)=>req('/api/admin/publish',{actor,method:'POST',json:{draftRevision:revision,note:'Integration test'}});
  return {call,req,state,save,publish,db:env.DB,env};
};
async function uploadFile(app,name,type,bytes,originalFile){
  const init=await app.req('/api/admin/media/upload',{method:'POST',json:{name,type,size:bytes.length,originalFile}});
  if(init.status!==200)return init;
  app.env.BUCKET.files.set('incoming/'+init.data.ticket,new Blob([bytes],{type}));
  return app.req('/api/admin/media/upload',{method:'PUT',json:{ticket:init.data.ticket}});
}
test('private admin, public rendering and cross-origin mutation controls',async()=>{
  const a=make();
  const anonymous=await a.call('/admin',{actor:null});
  assert.equal(anonymous.status,302);
  assert.equal(anonymous.headers.get('location'),'/admin/login');
  assert.equal((await a.req('/api/admin/state',{actor:null})).status,401);
  assert.equal((await a.req('/api/admin/state',{actor:'visitor@example.test'})).status,403);
  assert.equal((await a.call('/admin/assets/admin.js',{actor:null})).status,302);
  assert.equal((await a.call('/admin/preview/',{actor:'visitor@example.test'})).status,403);
  const home=await a.call('/',{actor:null});
  assert.equal(home.status,200);assert.match(await home.text(),/Civil infrastructure<br>built to last/);
  assert.match(home.headers.get('content-security-policy'),/object-src 'none'/);
  assert.equal((await a.call('/project-delad-bays.html',{actor:null})).status,200);
  const state=await a.state();
  assert.equal(state.draft.projects.length,33);
  assert.equal(state.draft.projects.filter(x=>x.status==='Completed').length,22);
  assert.equal(state.draft.services.length,6);
  assert.equal(state.draft.team.length,15);
  assert.equal((await a.save(state,{origin:'https://unrelated.example.test'})).data.code,'ORIGIN');
});
test('draft isolation, exact revision preview, publish and rollback',async()=>{
  const a=make(), initial=await a.state();
  const edited=structuredClone(initial);
  edited.draft.pages.home.title='Draft test <b>title</b>';
  edited.draft.company.officeLat=21.2;
  edited.draft.company.officeLng=72.84;
  const first=await a.save(edited);
  assert.equal(first.status,200);
  const rev=first.data.meta.draftRevision;
  assert.equal(rev,initial.meta.draftRevision+1);
  assert.equal(first.data.meta.hasChanges,true);
  assert.doesNotMatch(await (await a.call('/')).text(),/Draft test/);
  assert.equal((await a.save(edited)).data.code,'REVISION_CONFLICT');
  assert.equal((await a.publish(rev)).data.code,'PREVIEW_REQUIRED');
  const preview=await a.call('/admin/preview/');
  assert.equal(preview.status,200);
  const html=await preview.text();
  assert.match(html,/Draft test &lt;b&gt;title&lt;\/b&gt;/);
  assert.match(html,/noindex,nofollow/);
  assert.match(html,/\/admin\/preview\/projects\.html/);
  assert.equal((await a.state()).meta.reviewed,true);
  const second=structuredClone(first.data);
  second.draft.pages.about.lead='Updated after opening the old preview.';
  const saved=await a.save(second);
  assert.equal(saved.status,200);
  assert.equal((await a.publish(saved.data.meta.draftRevision)).data.code,'PREVIEW_REQUIRED');
  await a.call('/admin/preview/about.html');
  const result=await a.publish(saved.data.meta.draftRevision);
  assert.equal(result.status,200);
  assert.equal(result.data.meta.release,1);
  assert.equal(result.data.meta.hasChanges,false);
  assert.match(await (await a.call('/')).text(),/Draft test/);
  assert.match(await (await a.call('/assets/site-data.js')).text(),/"lat":21.2,"lng":72.84/);
  const history=(await a.req('/api/admin/history')).data;
  assert.deepEqual(history.releases.map(x=>x.release_id),[1,0]);
  assert.ok(history.events.some(e=>e.action==='Release published'));
  const restored=await a.req('/api/admin/restore',{method:'POST',json:{draftRevision:result.data.meta.draftRevision,release:0}});
  assert.equal(restored.status,200);
  assert.doesNotMatch(restored.data.draft.pages.home.title,/Draft test/);
  assert.match(await (await a.call('/')).text(),/Draft test/);
  await a.call('/admin/preview/');
  assert.equal((await a.publish(restored.data.meta.draftRevision)).data.meta.release,2);
  assert.doesNotMatch(await (await a.call('/')).text(),/Draft test/);
});
test('role boundaries on drafts, deletes, users, publish and restore',async()=>{
  const a=make();
  for(const [email,role] of [[EDITOR,'editor'],[PUBLISHER,'publisher']]){
    const res=await a.req('/api/admin/users',{method:'PUT',json:{email,role}});
    assert.equal(res.status,200);
  }
  const s=await a.state(EDITOR);
  s.draft.projects[0].title='Editor updated title';
  const edit=await a.save(s,{actor:EDITOR});
  assert.equal(edit.status,200);
  const dropped=structuredClone(edit.data);
  dropped.draft.projects.shift();
  assert.equal((await a.save(dropped,{actor:EDITOR})).status,403);
  assert.equal((await a.publish(edit.data.meta.draftRevision,EDITOR)).status,403);
  assert.equal((await a.req('/api/admin/users',{actor:EDITOR})).status,403);
  assert.equal((await a.req('/api/admin/backup',{actor:EDITOR})).status,403);
  assert.equal((await a.req('/api/admin/restore',{actor:PUBLISHER,method:'POST',json:{release:0,draftRevision:edit.data.meta.draftRevision}})).status,403);
  await a.call('/admin/preview/',{actor:EDITOR});
  assert.equal((await a.publish(edit.data.meta.draftRevision,PUBLISHER)).data.code,'PREVIEW_REQUIRED');
  await a.call('/admin/preview/',{actor:PUBLISHER});
  assert.equal((await a.publish(edit.data.meta.draftRevision,PUBLISHER)).status,200);
  assert.match(await (await a.call('/project-delad-bays.html')).text(),/Editor updated title/);
});
test('media access, upload validation, new project pins and JSON backup',async()=>{
  const a=make();
  const bad=await uploadFile(a,'fake.png','image/png',Buffer.from('not a real image data stream'));
  assert.equal(bad.status,415);
  const migratedId='42e14f40-bc22-4d43-a80c-d01e4c02464a';
  const uploaded=await uploadFile(a,'Site test photo.png','image/png',png,'https://previous.example.test/admin/media/'+migratedId);
  assert.equal(uploaded.data.id,migratedId);
  assert.equal(uploaded.status,201);
  const id=uploaded.data.id;
  assert.equal((await a.call('/media/'+id,{actor:null})).status,404);
  assert.equal((await a.call('/admin/media/'+id,{actor:null})).status,302);
  assert.equal((await a.call('/admin/media/'+id)).headers.get('content-type'),'image/png');
  const s=await a.state();
  const project={...s.draft.projects[0],id:'new-bridge-site',title:'New Bridge Site',service:'bridges',pinMode:'custom',pinLat:21.23,pinLng:72.93,precision:'locality',cover:id,photos:[id],featured:true,featureOrder:1};
  s.draft.projects.push(project);
  const invalid=structuredClone(s);invalid.draft.projects.at(-1).pinLng=null;
  assert.equal((await a.save(invalid)).status,422);
  const saved=await a.save(s);
  assert.equal(saved.status,200);
  assert.equal((await a.call('/project-new-bridge-site.html')).status,404);
  const pv=await a.call('/admin/preview/project-new-bridge-site.html');
  assert.equal(pv.status,200);assert.match(await pv.text(),/Work-area pin/);
  const published=await a.publish(saved.data.meta.draftRevision);
  assert.equal(published.status,200);
  assert.equal((await a.call('/project-new-bridge-site.html')).status,200);
  assert.equal((await a.call('/media/'+id,{actor:null})).status,200);
  assert.match(await (await a.call('/sitemap.xml')).text(),/project-new-bridge-site.html/);
  assert.match(await (await a.call('/assets/site-data.js')).text(),/custom-new-bridge-site/);
  const archive=await a.req('/api/admin/media',{method:'PATCH',json:{id,archived:true}});
  assert.equal(archive.status,200);
  assert.equal((await a.call('/media/'+id)).status,200);
  const backup=await a.req('/api/admin/backup');
  assert.equal(backup.data.format,'dhanaakshi-cms');assert.equal(backup.data.content.projects.length,34);
  assert.doesNotMatch(JSON.stringify(backup.data),/cms-owner@example.test/);
  const changed=structuredClone(published.data);changed.draft.projects.at(-1).visible=false;
  const hidden=await a.save(changed);assert.equal(hidden.status,200);
  await a.call('/admin/preview/');
  assert.equal((await a.publish(hidden.data.meta.draftRevision)).status,200);
  assert.equal((await a.call('/project-new-bridge-site.html')).status,404);
  assert.equal((await a.call('/media/'+id,{actor:null})).status,404);
  const last=await a.state();
  const restore=await a.req('/api/admin/restore',{method:'POST',json:{draftRevision:last.meta.draftRevision,backup:backup.data}});
  assert.equal(restore.status,200);assert.equal(restore.data.draft.projects.at(-1).visible,true);
});

test('legacy drafts and releases gain display defaults without changing records or revision',async()=>{
  const a=make(),original=await a.state();
  const legacy=structuredClone(original.draft);
  delete legacy.footer;
  delete legacy.company.phone2;
  delete legacy.pages.clients;
  for(const key of ['team','missionVision','values','aboutDirector','machinery','documents','officeMap'])delete legacy.sections[key];
  legacy.clients[0].name='Existing client with a saved edit';
  legacy.pages.resources.title='Existing resources heading';
  const raw=JSON.stringify(legacy);
  await a.db.prepare('UPDATE cms_state SET draft_json=?,published_json=? WHERE id=1').bind(raw,raw).run();
  await a.db.prepare('UPDATE cms_releases SET content_json=? WHERE release_id=0').bind(raw).run();
  const current=await a.state();
  assert.equal(current.meta.draftRevision,original.meta.draftRevision);
  assert.equal(current.meta.hasChanges,false);
  assert.equal(current.draft.sections.team,true);
  assert.equal(current.draft.sections.machinery,true);
  assert.equal(current.draft.pages.clients.visible,true);
  assert.equal(current.draft.clients[0].name,legacy.clients[0].name);
  assert.equal(current.draft.pages.resources.title,legacy.pages.resources.title);
  assert.match(await (await a.call('/clients.html')).text(),/Existing client with a saved edit/);
  assert.match(await (await a.call('/admin/preview/clients.html')).text(),/Existing client with a saved edit/);
  assert.equal((await a.save(current)).data.meta.draftRevision,current.meta.draftRevision);
  const snapshot=(await a.db.prepare('SELECT draft_json FROM cms_state WHERE id=1').bind().first()).draft_json;
  assert.equal(snapshot,raw);
  current.draft.sections.team=false;
  const edited=await a.save(current);
  const restored=await a.req('/api/admin/restore',{method:'POST',json:{draftRevision:edited.data.meta.draftRevision,release:0}});
  assert.equal(restored.status,200);
  assert.equal(restored.data.draft.sections.team,true);
  assert.equal(restored.data.meta.hasChanges,false);
});

test('visibility switches hide whole sections in draft and restore them without removing records',async()=>{
  const a=make(),s=await a.state(),teamCount=s.draft.team.length,equipmentCount=s.draft.machinery.length;
  s.draft.sections.team=false;s.draft.sections.machinery=false;s.draft.sections.values=false;
  s.draft.sections.missionVision=false;s.draft.sections.aboutDirector=false;s.draft.sections.officeMap=false;
  const result=await a.save(s);
  assert.equal(result.status,200);
  assert.equal(result.data.draft.team.length,teamCount);
  assert.equal(result.data.draft.machinery.length,equipmentCount);
  assert.match(await (await a.call('/about.html')).text(),/id="team"/);
  assert.match(await (await a.call('/resources.html')).text(),/class="machinery-table"/);
  const home=await (await a.call('/admin/preview/')).text();
  assert.doesNotMatch(home,/Team members/);
  assert.match(home,/stats--three/);
  assert.match(home,/Completed projects/);
  const about=await (await a.call('/admin/preview/about.html')).text();
  assert.doesNotMatch(about,/id="team"|Our values|Our mission|leadership-note/);
  const resources=await (await a.call('/admin/preview/resources.html')).text();
  assert.doesNotMatch(resources,/machinery-table|Company profile &amp; equipment/);
  assert.match(resources,/Company resources/);
  assert.match(resources,/Download PDF/);
  const contact=await (await a.call('/admin/preview/contact.html')).text();
  assert.doesNotMatch(contact,/id="office"|data-location-map="office"|leaflet\.js/);
  assert.match(contact,/contact\.html#contact-details/);
  const data=await (await a.call('/admin/preview/assets/site-data.js')).text();
  assert.doesNotMatch(data,/"office":/);
  assert.equal((await a.publish(result.data.meta.draftRevision)).status,200);
  assert.doesNotMatch(await (await a.call('/about.html')).text(),/id="team"/);
  const restored=await a.state();
  restored.draft.sections.team=true;restored.draft.sections.machinery=true;
  const restoredDraft=await a.save(restored);
  assert.equal(restoredDraft.status,200);
  assert.match(await (await a.call('/admin/preview/about.html')).text(),/id="team"/);
  assert.match(await (await a.call('/admin/preview/resources.html')).text(),/machinery-table/);
});

test('client directory shares ordered visible records, routes, and media with the homepage',async()=>{
  const a=make();
  const upload=await uploadFile(a,'test-logo.png','image/png',png);
  assert.equal(upload.status,201);
  const logo=upload.data.id;
  const s=await a.state();
  s.draft.clients.push({id:'new-department',name:'New Civil Infrastructure Department',description:'Example client for layout',logo,visible:true,order:0});
  s.draft.clients.push({id:'hidden-department',name:'Hidden Test Department',description:'Do not show',logo:'',visible:false,order:1});
  s.draft.pages.clients.metaTitle='Our client directory';
  const edited=await a.save(s);
  assert.equal(edited.status,200);
  const draftHome=await (await a.call('/admin/preview/')).text();
  const draftPage=await (await a.call('/admin/preview/clients.html')).text();
  for(const html of [draftHome,draftPage]){
    assert.match(html,/client-directory-grid/);
    assert.equal((html.match(/class="client-card"/g)||[]).length,5);
    assert.ok(html.indexOf('New Civil Infrastructure Department')<html.indexOf('class="client-card-name">GETCO'));
    assert.doesNotMatch(html,/Hidden Test Department/);
  }
  assert.match(draftHome,/\/admin\/preview\/clients\.html/);
  assert.match(draftPage,/<title>Our client directory/);
  assert.doesNotMatch(await (await a.call('/clients.html')).text(),/New Civil Infrastructure Department/);
  edited.data.draft.sections.clients=false;
  const pageOnly=await a.save(edited.data);
  await a.call('/admin/preview/clients.html');
  assert.equal((await a.publish(pageOnly.data.meta.draftRevision)).status,200);
  assert.doesNotMatch(await (await a.call('/')).text(),/client-directory-grid/);
  assert.match(await (await a.call('/clients.html')).text(),new RegExp('/media/'+logo));
  assert.equal((await a.call('/media/'+logo,{actor:null})).status,200);
  assert.match(await (await a.call('/sitemap.xml')).text(),/clients\.html/);
  const next=await a.state();
  next.draft.pages.clients.visible=false;
  const hidden=await a.save(next);
  await a.call('/admin/preview/');
  assert.equal((await a.publish(hidden.data.meta.draftRevision)).status,200);
  assert.equal((await a.call('/clients.html')).status,404);
  assert.doesNotMatch(await (await a.call('/')).text(),/clients\.html/);
  assert.doesNotMatch(await (await a.call('/sitemap.xml')).text(),/clients\.html/);
  assert.equal((await a.call('/media/'+logo,{actor:null})).status,404);
  assert.equal((await a.state()).draft.clients.length,s.draft.clients.length);
});

test('visitor map configuration uses Google only with a browser key and the selected provider',async()=>{
  const a=make(),current=await a.state();
  const maps=async(path='/assets/site-data.js')=>{
    const response=await a.call(path);
    const js=await response.text();
    return JSON.parse(js.slice('window.DC_DATA = '.length,-2));
  };
  assert.equal(current.googleMapsConfigured,false);
  assert.equal(current.draft.company.mapProvider,'google');
  assert.equal((await maps()).map.provider,'openstreetmap');
  assert.equal(Object.hasOwn((await maps()).map,'googleKey'),false);
  assert.doesNotMatch((await a.call('/contact.html')).headers.get('content-security-policy'),/maps\.googleapis\.com/);

  const key='sample-restricted-browser-key-0123';
  a.env.GOOGLE_MAPS_API_KEY=key;
  assert.equal((await a.state()).googleMapsConfigured,true);
  assert.equal((await maps()).map.provider,'google');
  assert.equal((await maps()).map.googleKey,key);
  const contact=await a.call('/contact.html');
  assert.match(contact.headers.get('content-security-policy'),/script-src 'self' https:\/\/maps\.googleapis\.com/);
  assert.match(await contact.text(),/visitor-maps\.js/);
  assert.doesNotMatch((await a.call('/admin')).headers.get('content-security-policy'),/maps\.googleapis\.com/);
  assert.doesNotMatch(JSON.stringify((await a.req('/api/admin/backup')).data),new RegExp(key));
  const edited=await a.state();
  edited.draft.company.mapProvider='openstreetmap';
  const saved=await a.save(edited);
  assert.equal(saved.status,200);
  assert.equal(saved.data.googleMapsConfigured,true);
  assert.equal((await maps('/admin/preview/assets/site-data.js')).map.provider,'openstreetmap');
  assert.equal(Object.hasOwn((await maps('/admin/preview/assets/site-data.js')).map,'googleKey'),false);
  assert.equal((await maps()).map.provider,'google');
  await a.call('/admin/preview/projects.html');
  assert.equal((await a.publish(saved.data.meta.draftRevision)).status,200);
  assert.equal((await maps()).map.provider,'openstreetmap');
});

test('footer edits and two independent phone numbers survive draft, publication and backup',async()=>{
  const a=make(),initial=await a.state();
  const oldPublic=await (await a.call('/')).text();
  initial.draft.company.phone2='+91 98765 43210';
  Object.assign(initial.draft.footer,{
    description:'Civil delivery & trusted partnerships.',
    quickLinksLabel:'Explore Dhanaakshi',expertiseLabel:'Our civil services',
    contactLabel:'Reach our office',brochureLabel:'Download credentials',
    copyrightText:'Dhanaakshi Corporation. All rights reserved.',
    tagline:'Built with care.',
  });
  const saved=await a.save(initial);
  assert.equal(saved.status,200);
  assert.equal(saved.data.draft.company.phone2,'+91 98765 43210');
  assert.equal(await (await a.call('/')).text(),oldPublic);
  const footer=html=>html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
  const preview=footer(await (await a.call('/admin/preview/')).text());
  assert.match(preview,/href="tel:\+919510834029">\+91 95108 34029<\/a>/);
  assert.match(preview,/href="tel:\+919876543210">\+91 98765 43210<\/a>/);
  for(const copy of ['Civil delivery &amp; trusted partnerships.','Explore Dhanaakshi','Our civil services','Reach our office','Download credentials','All rights reserved.','Built with care.'])assert.ok(preview.includes(copy),copy);
  assert.equal((await a.publish(saved.data.meta.draftRevision)).status,200);
  for(const path of ['/','/about.html','/projects.html','/clients.html','/contact.html']){
    const html=await (await a.call(path)).text();
    assert.match(footer(html),/href="tel:\+919876543210"/);
    assert.match(footer(html),/Reach our office/);
  }
  const contact=await (await a.call('/contact.html')).text();
  assert.match(contact,/<div class="contact-phone-list">[\s\S]*?href="tel:\+919876543210"/);
  const backup=(await a.req('/api/admin/backup')).data;
  const current=await a.state();
  current.draft.company.phone2='';
  current.draft.footer.quickLinks=false;
  current.draft.footer.expertise=false;
  current.draft.footer.brochure=false;
  current.draft.footer.backToTop=false;
  const cleared=await a.save(current);
  assert.equal(cleared.status,200);
  const reduced=footer(await (await a.call('/admin/preview/')).text());
  assert.doesNotMatch(reduced,/98765|Explore Dhanaakshi|Our civil services|Download credentials|Back to top/);
  assert.match(reduced,/footer-top--2/);
  assert.equal(reduced.match(/href="tel:/g).length,1);
  assert.match(footer(await (await a.call('/')).text()),/98765/);
  const restored=await a.req('/api/admin/restore',{method:'POST',json:{draftRevision:cleared.data.meta.draftRevision,backup}});
  assert.equal(restored.status,200);
  assert.equal(restored.data.draft.company.phone2,'+91 98765 43210');
  assert.equal(restored.data.draft.footer.quickLinks,true);
});

test('footer input rejects combined phones and safely renders edited text',async()=>{
  const a=make(),s=await a.state(),revision=s.meta.draftRevision;
  for(const [field,invalid] of [['phone','9510834029 / 9876543210'],['phone2','9876543210,1234567890'],['phone2','12'],['phone2','+91 hello']]){
    const edit=structuredClone(s);
    edit.draft.company[field]=invalid;
    const result=await a.save(edit);
    assert.equal(result.status,422);
    assert.match(result.data.error,/Phone number [12]/);
    assert.equal((await a.state()).meta.draftRevision,revision);
  }
  s.draft.company.phone2='0261 123 4567';
  s.draft.footer.description='<script>alert("footer")</script>';
  s.draft.footer.contactLabel='<img src=x onerror=alert(1)>';
  const saved=await a.save(s);
  assert.equal(saved.status,200);
  const html=await (await a.call('/admin/preview/')).text();
  const footer=html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
  assert.match(footer,/href="tel:02611234567"/);
  assert.match(footer,/&lt;script&gt;alert\(&quot;footer&quot;\)&lt;\/script&gt;/);
  assert.doesNotMatch(footer,/<script|<img src=x/);
  const hidden=await a.state();
  hidden.draft.footer.contact=false;
  const off=await a.save(hidden);
  assert.equal(off.status,200);
  assert.doesNotMatch((await (await a.call('/admin/preview/')).text()).match(/<footer\b[\s\S]*?<\/footer>/)[0],/href="tel:/);
});
