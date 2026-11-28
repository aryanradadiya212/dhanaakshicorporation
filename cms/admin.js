(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const formatDate=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
  const date=value=>value&&Number.isFinite(Date.parse(value))?formatDate.format(new Date(value)):'—';
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const icons={
    dashboard:'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
    preview:'M3 4h18v13H3zM8 21h8m-4-4v4',pages:'M7 3h8l4 4v14H7zM14 3v5h5M10 12h6m-6 4h6',
    projects:'M3 7h18v13H3zM8 7V4h8v3m-13 5h18m-10 0v2h2v-2',
    services:'M3 20h18M5 20v-9h4v9m2 0V4h5v16m2 0v-6h3v6',
    media:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5m-5-9h.01',
    gallery:'M4 7h15v13H4zM7 4h14v13M4 17l5-5 4 4 3-3 3 3',
    clients:'M3 21v-4c0-2 2-4 5-4s5 2 5 4v4m3-8c3 0 5 2 5 4v4M8 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6m8 0a3 3 0 1 1 0 6',
    documents:'M6 3h8l4 4v14H6zm8 0v5h4m-9 4h6m-6 4h6',
    updates:'M3 4h15v16H3zm15 6h3v8l-3 2M6 8h9m-9 4h9m-9 4h6',
    team:'M4 19h16v2H4zm2-4 1-7 3-2V4h4v2l3 2 1 7M3 15h18',
    seo:'M9 3h7l4 4v9M9 3v5M4 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8m3 7 4 4m1-11h5m-5 4h5',
    settings:'M4 5h16M4 12h16M4 19h16M8 3v4m7 3v4m-5 3v4',
    footer:'M3 4h18v16H3zM3 14h18M7 17h3m4 0h3',
    users:'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zm-3 9 2 2 4-4',
    activity:'M4 12h4l2-6 4 12 2-6h4M3 3h18v18H3z',
    backup:'M4 7h16v14H4zm-1-4h18v4H3zm6 8h6m-3 1v5m-3-2 3 3 3-3',
  };
  const svg=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
  const groups=[
    ['Workspace',[['dashboard','Dashboard'],['preview','Preview & publish']]],
    ['Website content',[['pages','Page Manager'],['footer','Footer'],['projects','Projects'],['services','Services'],['media','Media Library'],['gallery','Gallery'],['clients','Clients'],['documents','Documents'],['updates','Updates'],['team','Team & equipment']]],
    ['Administration',[['seo','SEO'],['settings','Site settings'],['users','Users'],['activity','Activity log'],['backup','Backup & restore']]],
  ];
  const titleFor=Object.fromEntries(groups.flatMap(([,rows])=>rows));
  const pageKeys=['home','about','services','projects','clients','resources','contact','gallery','updates'];
  const pageNames={home:'Homepage',about:'About Us',services:'Services',projects:'Projects',clients:'Clients',resources:'Resources',contact:'Contact',gallery:'Gallery',updates:'Updates'};
  const artKeys=[['substations','Substation foundations'],['bridges','Bridge'],['roads','RCC road'],['buildings','Building'],['trenches','Cable trench'],['railway','Railway']];
  const teamGroups=['Leadership','Engineering','Site Supervision'];
  const visibilityGroups=[
    ['About Us',[
      ['sections.team','Team','People cards on About Us and the team members count on Home.'],
      ['sections.missionVision','Mission & vision','The mission and vision section on About Us.'],
      ['sections.values','Company values','The values cards on About Us.'],
      ['sections.aboutDirector','Director’s Message on About Us','The Director’s Message on About Us.'],
    ]],
    ['Resources & Contact',[
      ['sections.machinery','Equipment','The plant and machinery table on Resources.'],
      ['sections.documents','Documents listing','The PDF list on Resources. The footer company profile link is separate.'],
      ['sections.officeMap','Office map','The map on Contact. The office address remains visible.'],
    ]],
    ['Homepage',[
      ['sections.metrics','Company statistics','The experience and project counts on Home.'],
      ['sections.company','Company introduction','The company overview on Home.'],
      ['sections.director','Director’s Message on Home','The Director’s Message on Home.'],
      ['sections.services','Civil services','The service cards on Home.'],
      ['sections.featured','Featured projects','The featured project cards on Home.'],
      ['sections.clients','Clients on Home','The client grid on Home, separate from the Clients page.'],
      ['sections.map','Project locations on Home','The section that links to the project map.'],
    ]],
    ['Optional pages',[
      ['pages.clients.visible','Clients page','The full client directory and its menu link.'],
      ['pages.gallery.visible','Gallery page','The visitor gallery and its links.'],
      ['pages.updates.visible','Updates page','Company news and its links.'],
    ]],
  ];
  const roleLabels={owner:'Owner',publisher:'Publisher',editor:'Editor'};

  let state=null,draft=null,screen='dashboard',chosen={},editTab='details',page='home',seoPage='home',teamTab='team';
  let filter='',statusFilter='all',mediaFilter='',dirty=false,busy=false,noticeTimer=0;
  let history=null,users=null,device='desktop',map=null,mapKey='',publishNote='';
  const role=()=>state?.user?.role;
  const owner=()=>role()==='owner';
  const m=()=>state.meta;
  const main=()=> $('main-content');
  const get=path=>path.split('.').reduce((v,k)=>v?.[k],draft);
  function set(path,value){
    const keys=path.split('.');let parent=draft;
    for(const key of keys.slice(0,-1))parent=parent[key];
    parent[keys.at(-1)]=value;dirty=true;updateWorkflow();
  }
  const fieldID=path=>'edit-'+path.replace(/\./g,'-');
  const slug=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70).replace(/-$/,'');
  const targetFor=()=>screen==='team'?teamTab:screen;
  const dataURL=x=>x.asset||'/admin/media/'+encodeURIComponent(x.id);
  function notice(message,error=false) {
    const box=$('notice');box.textContent=message;box.classList.toggle('error',error);box.hidden=false;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>box.hidden=true,error?10000:4700);
  }
  async function api(path,options={}){
    const opts={...options,headers:{...options.headers},credentials:'same-origin'};
    if('json' in options){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(options.json);delete opts.json;}
    const res=await fetch('/api/admin/'+path,opts);
    if(!(res.headers.get('content-type')||'').includes('application/json'))throw new Error('The Admin session may have expired. Reload and sign in again.');
    const data=await res.json();
    if(!res.ok){const error=new Error(data.error||'Could not complete this action.');error.code=data.code;throw error;}
    return data;
  }
  const badge=(label,kind='')=>'<span class="badge '+kind+'">'+h(label)+'</span>';
  const action=(label,key,kind='secondary',extra='')=>`<button type="button" class="btn ${kind}" data-action="${h(key)}" ${extra}>${h(label)}</button>`;
  const empty=(title,desc,icon='pages')=>`<div class="empty">${svg(icon)}<strong>${h(title)}</strong><p>${h(desc)}</p></div>`;
  const heading=(title,description,buttons='',label='WEBSITE ADMIN')=>`<div class="page-heading"><div><div class="overline">${h(label)}</div><h1>${h(title)}</h1><p>${h(description)}</p></div>${buttons?`<div class="actions">${buttons}</div>`:''}</div>`;
  const panel=(body,cls='')=>`<section class="panel ${cls}">${body}</section>`;
  const labelFor=(row)=>row?.title||row?.name||'Untitled';
  const howMany=(items)=>items.filter(x=>x.visible).length;
  const opts=(choices,value)=>choices.map(choice=>{
    const [k,label]=Array.isArray(choice)?choice:[choice,choice];
    return `<option value="${h(k)}"${String(value)===String(k)?' selected':''}>${h(label)}</option>`;
  }).join('');
  function updateWorkflow(){
    if(!state)return;
    $('workflow').hidden=false;
    const status=dirty?badge('Unsaved changes','amber'):m().hasChanges?badge('Saved draft','amber'):badge('Published','green');
    const review=m().reviewed&&!dirty?badge('Preview opened','green'):'';
    $('workflow').innerHTML=`<div class="workflow-info">${status}<span>Draft ${m().draftRevision} · Release ${m().release}</span>${review}</div>
      <div class="actions">${action('Save draft','save','secondary',busy||!dirty?'disabled':'')}${action('Preview','preview','secondary',busy?'disabled':'')}${state.user.canPublish?action('Publish','publish','primary',busy||(!dirty&&!m().hasChanges)?'disabled':''):''}</div>`;
  }
  function drawNav(){
    $('admin-nav').innerHTML=groups.map(([name,rows])=>`<div class="nav-group"><span>${h(name)}</span>${rows.filter(([id])=>owner()||!['users','backup'].includes(id)).map(([id,label])=>`<a class="nav-item" href="#${id}"${id===screen?' aria-current="page"':''}>${svg(id)}${h(label)}</a>`).join('')}</div>`).join('');
    $('account').innerHTML=`<strong>${h(roleLabels[role()])}</strong><p>${h(state.user.email)}</p><form action="/admin/logout" method="post"><button type="submit" class="sign-out">Sign out</button></form>`;
    $('crumb').textContent=titleFor[screen]||'Dashboard';
  }
  function setBusy(next){
    busy=next;
    main().inert=next;
    updateWorkflow();
  }
  function attachState(data,reset=true){
    state=data;
    if(reset){draft=structuredClone(data.draft);dirty=false;}
    updateWorkflow();
  }
  function sidebar(open){
    $('sidebar').classList.toggle('open',open);$('sidebar-toggle').setAttribute('aria-expanded',String(open));
    $('sidebar-toggle').setAttribute('aria-label',open?'Close admin navigation':'Open admin navigation');$('sidebar-scrim').hidden=!open;
    if(open)$('admin-nav').querySelector('[aria-current]')?.focus();
  }
  function navigate(id){
    if(!Object.hasOwn(titleFor,id)||(!owner()&&['users','backup'].includes(id)))id='dashboard';
    if(location.hash!=='#'+id)location.hash=id;
    else changeScreen(id);
  }
  function changeScreen(id){
    if(!Object.hasOwn(titleFor,id)||(!owner()&&['users','backup'].includes(id)))return;
    screen=id;filter='';statusFilter='all';editTab='details';sidebar(false);drawNav();render();window.scrollTo({top:0});
    if(['activity','backup','dashboard'].includes(id))loadHistory(id);
    if(id==='users')loadUsers();
  }
  async function loadHistory(forView){
    try{history=await api('history');if(screen===forView)render();}
    catch(error){if(screen===forView)notice(error.message,true);}
  }
  async function loadUsers(){
    try{users=await api('users');if(screen==='users')render();}
    catch(error){notice(error.message,true);}
  }
  function dashboard(){
    const cards=[[howMany(draft.projects),'Visible projects','projects'],[howMany(draft.services),'Civil services','services'],[howMany(draft.team),'Team members','team'],[state.media.filter(x=>!x.archived).length,'Media & documents','media']];
    const activities=(history?.events||[]).slice(0,4);
    return heading('Website dashboard','Manage the Dhanaakshi Corporation website from one workspace.','',draft.company.name)
      +panel(`<div><div class="overline">Content workflow</div><h2>Plan, preview and publish.</h2><p>Update project details, services and company information in your draft. The website changes only after you publish.</p></div>
      <ol class="stages"><li><b>1</b>Draft<span>${dirty?'Unsaved':m().hasChanges?'Changes saved':'Up to date'}</span></li><li><b>2</b>Preview<span>${m().reviewed?'Opened':'Ready to review'}</span></li><li><b>3</b>Publish<span>Release ${m().release}</span></li></ol>`,'hero-panel')
      +`<div class="dashboard-metrics">${cards.map(([n,label,key])=>panel(`<span class="metric-icon">${svg(key)}</span><div><strong>${n}</strong><span>${h(label)}</span></div>`,'metric')).join('')}</div>
      <div class="dash-columns">${panel(`<h2>Quick actions</h2><p class="subcopy">Jump to the most common updates.</p><div class="quicklinks">
      <a href="#projects">Manage projects <span aria-hidden="true">↗</span></a><a href="#pages">Edit homepage or Director’s Message <span aria-hidden="true">↗</span></a><a href="#media">Upload photos and PDFs <span aria-hidden="true">↗</span></a><a href="#settings">Update office or contact details <span aria-hidden="true">↗</span></a><a href="#footer">Edit footer &amp; phone numbers</a></div>`,'pad')}
      ${panel(`<h2>Recent activity</h2><p class="subcopy">${m().release?'Last published: '+h(date(m().publishedAt)):'Original website content · Release 0'}</p><div class="mini-list">${activities.length?activities.map(e=>`<div class="mini-row"><div><p>${h(e.action)}</p><small>${h(e.detail)}</small></div><small>${h(date(e.created_at))}</small></div>`).join(''):'<p class="muted">No content changes have been logged yet.</p>'}</div>`,'pad')}</div>`;
  }

  const f=(key,label,type='text',options={})=>({key,label,type,...options});
  const wide={wide:true};
  const req={required:true};
  const textarea=(key,label,options={})=>f(key,label,'area',{wide:true,...options});
  const order=f('order','Display order','number',{min:0,max:9999,help:'Lower numbers appear first.'});
  const showField=f('visible','Visible after publishing','check');
  const metaFields=[f('metaTitle','SEO title','text',{max:90}),textarea('metaDescription','SEO description',{max:270,rows:2})];
  const phoneFields=()=>[
    f('phone','Phone number 1','tel',{required:true,max:28,help:'Enter one number with country code, for example +91 95108 34029.'}),
    f('phone2','Phone number 2 (optional)','tel',{max:28,help:'Enter the second number here, or leave blank. Each number has its own call link.'}),
  ];
  const photoAlt=f('alt','Image alt text','text',{max:220,wide:true,help:'Briefly describe the image for visitors who cannot see it.'});
  const cover=f('cover','Cover photo','image',wide);
  const commonDetails={
    clients:[f('name','Client / department','text',req),textarea('description','Description'),f('logo','Client logo','image',wide),order,showField],
    documents:[f('title','Document title','text',req),textarea('description','Description'),f('file','PDF file','pdf',{wide:true,required:true}),order,showField],
    gallery:[f('title','Photo title','text',req),f('media','Photo','image',{wide:true,required:true}),{...photoAlt,required:true},textarea('description','Caption'),order,showField],
    updates:[f('title','Update title','text',req),f('date','Date','date',req),textarea('body','Update text',{required:true}),f('photo','Photo','image',wide),photoAlt,order,showField],
    team:[f('name','Name','text',req),f('role','Designation','text',req),f('group','Team group','select',{choices:teamGroups}),f('experience','Experience','text',{help:'For example, Over 15 years.'}),f('initials','Initials','text',{max:5,required:true}),f('photo','Portrait','image',wide),order,showField],
    machinery:[f('name','Equipment name','text',req),f('quantity','Quantity','number',{min:0,max:100000,required:true}),order,showField],
    values:[f('name','Value title','text',req),textarea('description','Description',{required:true}),order,showField],
  };
  const models={
    projects:{singular:'project',title:'Projects',desc:'Manage project details, status, map locations and photos.',name:'title'},
    services:{singular:'service',title:'Civil services',desc:'Manage the scope and descriptions shown on service pages.',name:'name'},
    clients:{singular:'client',title:'Clients & departments',desc:'Manage the names and logos shared by the homepage grid and the Clients page.',name:'name'},
    documents:{singular:'document',title:'Documents',desc:'Manage downloadable PDFs on the Resources page.',name:'title'},
    gallery:{singular:'photo',title:'Site gallery',desc:'Select real site photos and captions for the Gallery page.',name:'title'},
    updates:{singular:'update',title:'Company updates',desc:'Add dated news and announcements to the Updates page.',name:'title'},
    team:{singular:'team member',title:'Team',desc:'Manage people and roles shown on About Us.',name:'name'},
    machinery:{singular:'equipment item',title:'Equipment',desc:'Manage the plant and machinery list on Resources.',name:'name'},
    values:{singular:'value',title:'Company values',desc:'Manage the values displayed on About Us.',name:'name'},
  };
  function fieldsFor(key,row){
    if(key==='projects'){
      if(editTab==='media')return [cover,photoAlt,f('photos','Project gallery','images',wide)];
      if(editTab==='map')return [
        ...(row.pinMode==='original'?[f('original','Current locations','original-pin',{pins:state.originalPins[row.id]||[]})]:[]),
        f('pinMode','Map location','select',{wide:true,choices:[...(Object.hasOwn(state.originalPins,row.id)?[['original','Use original company profile pin']]:[]),['custom','Set a custom pin'],['none','No map pin']]}),
        ...(row.pinMode==='custom'?[
          f('pinLat','Latitude','number',{step:'any',min:-85,max:85,required:true}),f('pinLng','Longitude','number',{step:'any',min:-180,max:180,required:true}),
          f('pinLabel','Map label','text'),f('precision','Pin accuracy','select',{choices:[['site','Facility / exact site'],['locality','Locality / work area'],['region','Region']]}),
          f('map','Choose a point on the map','map',{lat:'pinLat',lng:'pinLng'}),
        ]:[]),
      ];
      if(editTab==='publish')return [showField,f('featured','Feature on homepage','check'),order,f('featureOrder','Featured order','number',{min:0,max:9999}),...metaFields];
      return [
        f('title','Project title','text',{wide:true,required:true}),f('id','Page slug','slug',{wide:true,help:'Created from the title. Saved slugs keep existing links working.'}),
        f('service','Civil service','select',{required:true,choices:draft.services.map(s=>[s.id,s.name+(s.visible?'':' (hidden)')])}),
        f('status','Work status','select',{choices:['Ongoing','Completed']}),f('client','Client / department','text',req),f('year','Year','text',{max:4,required:true,pattern:'(19|20|21)[0-9]{2}'}),
        f('location','Location / work area','text',{wide:true,required:true}),f('city','City / town'),f('district','District'),f('state','State'),
        textarea('scope','Scope of work',{required:true}),textarea('description','Additional details'),
      ];
    }
    if(key==='services'){
      if(editTab==='media')return [f('art','Default illustration','select',{choices:artKeys,wide:true}),cover,photoAlt];
      if(editTab==='publish')return [order,showField,...metaFields];
      return [f('name','Service name','text',{wide:true,required:true}),f('id','Page slug','slug',wide),f('short','Short label','text',{max:45,required:true}),textarea('intro','Summary',{required:true}),textarea('text','Service details',{required:true}),f('scope','Scope items (one per line)','lines',wide)];
    }
    return commonDetails[key];
  }
  function field(prefix,s){
    if(typeof s==='string')return `<h3 class="field-head">${h(s)}</h3>`;
    const path=prefix?prefix+'.'+s.key:s.key,id=fieldID(path),value=get(path),t=s.type;
    const help=s.help?`<small id="${id}-help">${h(s.help)}</small>`:'';
    const a=`id="${id}" data-path="${h(path)}" data-kind="${h(t)}"${s.required?' required':''}${s.help?` aria-describedby="${id}-help"`:''}`;
    if(t==='check')return `<label class="check" for="${id}"><input type="checkbox" ${a}${value?' checked':''}>${h(s.label)}</label>`;
    if(t==='original-pin')return `<div class="field wide"><div class="field-label">${h(s.label)}</div><div class="inline-note">${s.pins.length?s.pins.map(pin=>`<div><a class="pin-link" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(pin.lat+','+pin.lng)}" target="_blank" rel="noopener noreferrer">${h(pin.label)} ↗</a><br><span>${pin.precision==='site'?'Facility pin':'Work-area pin'} · ${pin.lat}, ${pin.lng}</span></div>`).join(''):'The original record has no plotted pin. Choose a custom pin to add one.'}</div></div>`;
    if(t==='map')return `<div class="field wide"><div class="field-label">${h(s.label)}</div><div class="pin-map" id="pin-picker" data-lat-path="${h(prefix+'.'+s.lat)}" data-lng-path="${h(prefix+'.'+s.lng)}" role="region" aria-label="Map pin picker"></div><small>Click the map or enter coordinates above. Confirm the point before publishing.</small><a class="pin-link" id="pin-external" target="_blank" rel="noopener noreferrer" hidden>Check pin in Google Maps ↗</a></div>`;
    if(t==='images'){
      const ids=new Set(value||[]),choices=state.media.filter(x=>x.type.startsWith('image/')&&(!x.archived||ids.has(x.id)));
      return `<div class="media-checks"><div class="field-label">${h(s.label)}</div><div class="media-choices">${choices.map(x=>`<label class="media-choice"><input type="checkbox" data-path="${h(path)}" data-kind="image-check" value="${h(x.id)}"${ids.has(x.id)?' checked':''}><img src="${h(dataURL(x))}" alt="" loading="lazy"><span>${h(x.name)}</span></label>`).join('')}</div><small class="muted">Upload more photos in the Media Library.</small></div>`;
    }
    let control;
    if(t==='area'||t==='lines'){
      const max=s.max?` maxlength="${s.max}"`:'';
      control=`<textarea ${a} rows="${s.rows||4}"${max}>${h(t==='lines'?(value||[]).join('\n'):value)}</textarea>`;
    }else if(t==='select'||t==='image'||t==='pdf'){
      const choices=t==='select'?s.choices:[
        ['',t==='pdf'?'Select a PDF':'No photo'],
        ...state.media.filter(x=>(t==='pdf'?x.type==='application/pdf':x.type.startsWith('image/'))&&(!x.archived||x.id===value)).map(x=>[x.id,x.name+(x.archived?' (archived)':'')]),
      ];
      control=`<select ${a}>${opts(choices,value)}</select>`;
    }else{
      const numeric=t==='number'?` min="${s.min??0}" max="${s.max??9999}" step="${s.step??1}"`:'';
      const other=(s.max&&t!=='number'?` maxlength="${s.max}"`:'')+(s.pattern?` pattern="${s.pattern}"`:'');
      const read=t==='slug'?' readonly':'';
      const slugValue=t==='slug'?(value?.startsWith('local@')?'Set after saving':value):value;
      control=`<input ${a} type="${['number','email','date','tel'].includes(t)?t:'text'}" value="${h(slugValue)}"${numeric}${other}${read}>`;
    }
    const current=(t==='image'||t==='pdf')&&state.media.find(x=>x.id===value);
    return `<div class="field${s.wide?' wide':''}"><label for="${id}">${h(s.label)}${s.required?' *':''}</label>${control}${help}${current?`<small>Selected: <a class="pin-link" href="${h(dataURL(current))}" target="_blank" rel="noopener">${h(current.name)}</a></small>`:''}</div>`;
  }
  const fieldGrid=(path,fields)=>`<div class="field-grid">${fields.map(x=>field(path,x)).join('')}</div>`;
  const form=(body)=>`<form class="editor-form" id="editor-form">${body}</form>`;
  function tabs(rows,current,kind){
    return `<div class="tabs" role="tablist" aria-label="Editor sections">${rows.map(([id,label])=>`<button type="button" class="tab" role="tab" aria-selected="${id===current}" data-action="${kind}" data-id="${id}">${h(label)}</button>`).join('')}</div>`;
  }
  function recordList(key){
    let rows=[...draft[key]].sort((a,b)=>a.order-b.order||labelFor(a).localeCompare(labelFor(b)));
    if(key==='projects'&&statusFilter!=='all')rows=rows.filter(x=>x.status===statusFilter);
    const words=filter.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if(words.length)rows=rows.filter(x=>words.every(w=>[labelFor(x),x.client,x.location,x.group,x.status,x.description].join(' ').toLowerCase().includes(w)));
    if(!rows.length)return empty('No matching records','Use Add to create an item or adjust the filter.',key==='machinery'||key==='values'?'team':key);
    return rows.map(x=>{
      const stage=!x.visible?'Hidden':state.publishedKeys[key]?.includes(x.id)?'On website':'Draft';
      const sub=[key==='projects'?x.status:x.role,key==='projects'?x.location:x.description].filter(Boolean).join(' · ').slice(0,92);
      return `<button class="record${x.id===chosen[key]?' selected':''}" type="button" data-action="select" data-id="${h(x.id)}" aria-pressed="${x.id===chosen[key]}"><span><strong>${h(labelFor(x))}</strong>${sub?`<small>${h(sub)}</small>`:''}</span>${badge(stage,stage==='On website'?'green':stage==='Hidden'?'gray':'amber')}</button>`;
    }).join('');
  }
  function recordEditor(key){
    const idx=draft[key].findIndex(x=>x.id===chosen[key]),model=models[key];
    if(idx<0)return empty('Select a '+model.singular,'Choose a record from the list or add a new one.');
    const row=draft[key][idx],prefix=key+'.'+idx;
    const nav=key==='projects'?tabs([['details','Details'],['media','Photos'],['map','Map pin'],['publish','Visibility & SEO']],editTab,'edit-tab'):key==='services'?tabs([['details','Details'],['media','Photo'],['publish','Visibility & SEO']],editTab,'edit-tab'):'';
    const userCanRemove=owner()||row.id.startsWith('local@');
    return `<div class="editor-head"><div><h2 id="record-heading">${h(labelFor(row))}</h2><p>${h(model.singular[0].toUpperCase()+model.singular.slice(1))} · ${row.id.startsWith('local@')?'New record':h(row.id)}</p></div>${userCanRemove?action('Remove','remove','danger small'):''}</div>${nav}${form(fieldGrid(prefix,fieldsFor(key,row)))}`;
  }
  function recordScreen(key){
    const model=models[key];
    if(chosen[key]===undefined)chosen[key]=draft[key][0]?.id||null;
    const hiddenPage=['gallery','updates'].includes(key)&&!draft.pages[key].visible;
    const hiddenSection=['team','machinery','values','documents'].includes(key)&&!draft.sections[key];
    const hiddenClients=key==='clients'&&!draft.sections.clients&&!draft.pages.clients.visible;
    const enable=hiddenPage||hiddenSection||hiddenClients?`<p class="inline-note">This content is switched off on the visitor site in the current draft. You can still edit it here or enable it in <a class="pin-link" href="#settings">Site settings</a>.</p>`:'';
    const teamNav=screen==='team'?tabs([['team','Team'],['machinery','Equipment'],['values','Values']],teamTab,'team-tab'):'';
    return heading(model.title,model.desc,action('Add '+model.singular,'add','primary'))
      +`<div class="stack">${enable}${teamNav}<div class="editor-layout">${panel(`<div class="list-controls"><input id="record-search" type="search" aria-label="Search ${h(model.title.toLowerCase())}" placeholder="Search records…" value="${h(filter)}">${key==='projects'?`<select id="status-filter" aria-label="Filter work status">${opts([['all','All work statuses'],'Ongoing','Completed'],statusFilter)}</select>`:''}</div><div class="list-scroll" id="record-list">${recordList(key)}</div>`,'list-panel')}
      <section class="panel" id="record-editor">${recordEditor(key)}</section></div></div>`;
  }
  function pageSelector(current,kind){
    return panel(pageKeys.map(key=>`<button type="button" class="record${key===current?' selected':''}" data-action="${kind}" data-id="${key}" aria-pressed="${key===current}"><strong>${h(pageNames[key])}</strong>${kind==='page-select'&&!draft.pages[key].visible?badge('Hidden','gray'):''}</button>`).join(''),'list-panel');
  }
  function pagesScreen(){
    const p=draft.pages[page], prefix='pages.'+page;
    const primary=[f('label','Menu label','text',req),textarea('title','Page title',{rows:2,max:200,required:true}),textarea('lead','Introduction',{rows:2}),textarea('body',page==='home'?'Company introduction':'Page text'),textarea('secondary','Additional text'),...(page==='home'?[]:[showField])];
    const home=page==='home'?fieldGrid('company',['Homepage banner',f('heroMedia','Banner photo','image',wide),f('heroAlt','Banner image alt text','text',wide),f('heroCaption','Photo caption'), 'Director’s Message',f('directorName','Director’s name','text',req),f('directorRole','Designation','text',req),textarea('directorMessage','Message',{required:true})])+`<p class="subcopy">Choose which sections visitors see in <a class="pin-link" href="#settings">Site settings</a>.</p>`:'';
    const about=page==='about'?fieldGrid('',['Mission and vision',textarea('mission','Our mission'),textarea('vision','Our vision')])+`<p class="subcopy">Director’s Message is shared with the homepage.</p>`:'';
    return heading('Page Manager','Edit the English copy and visibility of your website pages.')
      +`<div class="editor-layout">${pageSelector(page,'page-select')}${panel(`<div class="editor-head"><div><h2>${h(pageNames[page])}</h2><p>Changes stay in draft until published.</p></div>${badge(p.visible?'Visible':'Hidden',p.visible?'green':'gray')}</div>${form(fieldGrid(prefix,primary)+home+about)}`)}</div>`;
  }
  function seoScreen(){
    const p=draft.pages[seoPage];
    return heading('Search appearance','Set page titles and descriptions. Project and service SEO can be edited on each record.')
      +`<div class="editor-layout">${pageSelector(seoPage,'seo-select')}${panel(`<div class="editor-head"><div><h2>${h(pageNames[seoPage])} SEO</h2><p>Leave these blank to use the page title and introduction.</p></div></div>${form(fieldGrid('pages.'+seoPage,metaFields))}<div class="editor-form"><div class="inline-note"><strong>Current title</strong><br>${h(p.metaTitle||p.title)} | ${h(draft.company.seoTitle)}<br>${h(p.metaDescription||p.lead||draft.company.seoDescription)}</div></div>`)}</div>`;
  }
  function visibilitySettings(){
    const groups=visibilityGroups.map(([name,items])=>`<fieldset class="visibility-group"><legend>${h(name)}</legend><div class="visibility-options">
      ${items.map(([path,label,help])=>{
        const id=fieldID(path);
        return `<label class="visibility-toggle" for="${id}"><span class="visibility-copy"><strong id="${id}-label">${h(label)}</strong><small id="${id}-help">${h(help)}</small></span><span class="toggle-wrap">
          <input id="${id}" type="checkbox" role="switch" data-path="${h(path)}" data-kind="check" aria-labelledby="${id}-label" aria-describedby="${id}-help"${get(path)?' checked':''}>
          <span class="toggle-track" aria-hidden="true"></span><span class="toggle-state" aria-hidden="true"><span class="toggle-on">On</span><span class="toggle-off">Off</span></span></span></label>`;
      }).join('')}</div></fieldset>`).join('');
    return panel(`<h2>Section visibility</h2><p class="subcopy">Choose what visitors see. Switching off a section keeps its records in Admin. Save a draft, preview it and publish to apply your changes.</p><div class="visibility-groups">${groups}</div>`,'pad visibility-panel');
  }
  function mapProviderSettings(){
    const status=state.googleMapsConfigured
      ?'Google Maps browser key is configured. Preview a map before publishing changes.'
      :'Google Maps browser key is not connected. OpenStreetMap is used until a key is configured.';
    return panel(`<h2>Website maps</h2><p class="subcopy">Choose the map for the office, project directory and project details.</p><div class="editor-form">${fieldGrid('company',[f('mapProvider','Visitor map provider','select',{choices:[['google','Google Maps'],['openstreetmap','OpenStreetMap']]})])}</div><p class="inline-note">${h(status)}</p>`,'pad');
  }
  function settingsScreen(){
    const fields=['Company identity',f('name','Company name','text',req),f('identity','Designation','text',req),f('tagline','Tagline','text',req),f('experience','Years of experience','number',{min:0,max:200,required:true}),f('regions','Service regions (one per line)','lines',wide),f('brochure','Company profile PDF','pdf',wide),
      'Contact details',f('contact','Contact person','text',req),...phoneFields(),f('whatsapp','WhatsApp with country code','tel',req),f('email','Business email','email',req),textarea('address','Office address',{required:true}),
      'Office map',f('officeLabel','Office pin label','text',req),f('officeQuery','Google Maps search text','text',req),f('officeLat','Latitude','number',{step:'any',min:-85,max:85}),f('officeLng','Longitude','number',{step:'any',min:-180,max:180}),f('map','Choose the office pin','map',{lat:'officeLat',lng:'officeLng'}),
      'Default SEO',f('seoTitle','Site title','text',{max:90,required:true}),textarea('seoDescription','Site description',{max:270,required:true})];
    return heading('Site settings','Manage what visitors see, your business information and office location.')+`<p class="inline-note">Edit footer text, headings and visible links in <a class="pin-link" href="#footer">Footer</a>.</p><form class="stack" id="editor-form">${mapProviderSettings()}${visibilitySettings()}${panel(`<div class="editor-form">${fieldGrid('company',fields)}</div>`)}</form>`;
  }
  function footerScreen(){
    const copy=[
      'Footer text',
      textarea('description','Company description',{max:900,help:'Appears below the company designation in the footer.'}),
      f('tagline','Footer tagline','text',{max:180,help:'Leave blank to use the company tagline from Site settings.'}),
      f('copyrightText','Copyright text','text',{max:240,wide:true,help:'The year is added automatically. Leave blank to use the company name.'}),
      'Headings & link labels',
      f('quickLinksLabel','Quick links heading','text',{required:true,max:80}),
      f('expertiseLabel','Services heading','text',{required:true,max:80}),
      f('contactLabel','Contact heading','text',{required:true,max:80}),
      f('brochureLabel','Company profile link label','text',{required:true,max:80}),
      'Show in footer',
      f('quickLinks','Quick links','check'),f('expertise','Services','check'),
      f('contact','Contact details','check'),f('brochure','Company profile download','check'),
      f('backToTop','Back to top link','check'),
    ];
    const contact=['Phone numbers & contact details',...phoneFields(),
      f('email','Business email','email',{required:true,max:180}),
      textarea('address','Office address',{required:true,max:430}),
      f('brochure','Company profile PDF','pdf',wide)];
    return heading('Footer','Edit the footer shown on every page. Save a draft, preview it, then publish.',action('Preview','preview'))
      +`<form class="stack" id="editor-form">
        ${panel(`<div class="editor-form">${fieldGrid('footer',copy)}</div>`)}
        ${panel(`<div class="editor-form"><p class="inline-note">Contact details are shared with Site settings and the Contact page. Keep each phone number in its own field.</p>${fieldGrid('company',contact)}</div>`)}
      </form>`;
  }

  function mediaGrid(){
    const query=mediaFilter.trim().toLowerCase(),list=state.media.filter(x=>x.name.toLowerCase().includes(query)||x.type.includes(query));
    if(!list.length)return empty('No files match','Try a different name or upload a photo or PDF.','media');
    return list.map(x=>{
      const url=dataURL(x),image=x.type.startsWith('image/'),kb=x.size?Math.ceil(x.size/1024)+' KB':null;
      return panel(`<a class="asset-thumb" href="${h(url)}" target="_blank" rel="noopener" aria-label="Open ${h(x.name)}">${image?`<img src="${h(url)}" alt="" loading="lazy">`:'PDF'}</a>
        <div class="asset-info"><strong>${h(x.name)}</strong><p>${h([x.builtin?'Supplied asset':image?'Image':'PDF',kb,x.archived?'Archived':null].filter(Boolean).join(' · '))}</p>
        <div class="actions"><a class="btn ghost small" href="${h(url)}" download="${h(x.name)}">Download</a>${owner()&&!x.builtin?action(x.archived?'Restore':'Archive','archive','ghost small',`data-id="${h(x.id)}"`):''}</div></div>`,'asset');
    }).join('');
  }
  function mediaScreen(){
    return heading('Media Library','Upload photos and PDF documents, then select them from a content editor.')
      +panel(`<form class="file-picker" id="upload-form"><div class="field"><label for="media-upload">Upload a file</label><input id="media-upload" name="media" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required></div><button class="btn primary" type="submit">Upload</button>${owner()?'<details class="upload-migration"><summary>Import a file from the previous Admin</summary><label for="original-media">Original file link or ID</label><input id="original-media" type="text" maxlength="260" placeholder="Paste the original Media Library file link"></details>':''}</form><p class="subcopy">JPG, PNG or WebP up to 8 MB. PDF up to 16 MB. Files become available to visitors only when used in published content.</p>`,'pad')
      +`<div class="toolbar media-toolbar"><input type="search" id="media-search" placeholder="Search media…" aria-label="Search media" value="${h(mediaFilter)}"><span class="muted">${state.media.length} files</span></div><div class="gallery" id="media-grid">${mediaGrid()}</div>`;
  }
  const dateRows=rows=>rows.map(e=>`<tr><td>${h(date(e.created_at))}</td><td><strong>${h(e.action)}</strong><br><span class="muted">${h(e.detail)}</span></td><td>${h(e.actor_email)}</td></tr>`).join('');
  function activityScreen(){
    const entries=history?.events;
    return heading('Activity log','See who saved drafts, published releases, managed media or changed roles.',action('Refresh','history-refresh','ghost'))
      +panel(entries?.length?`<div class="table-wrap"><table><thead><tr><th scope="col">Time (IST)</th><th scope="col">Action</th><th scope="col">Account</th></tr></thead><tbody>${dateRows(entries)}</tbody></table></div>`:empty(entries?'No activity yet':'Loading activity…','Actions will appear here after a change is saved.','activity'));
  }
  function usersScreen(){
    return heading('Users','Manage which signed-in accounts can edit or publish content.')
      +`<div class="stack">${panel(`<h2>Grant a website role</h2><p class="subcopy">Create the account in Supabase Authentication first. Then assign the same email an Editor or Publisher role here. This does not send an invitation.</p>
        <form class="role-form" id="role-form"><div class="field"><label for="user-email">Account email</label><input id="user-email" type="email" maxlength="180" required></div><div class="field"><label for="user-role">Role</label><select id="user-role"><option value="editor">Editor — save drafts and upload</option><option value="publisher">Publisher — also publish</option></select></div><button type="submit" class="btn primary">Save role</button></form>`,'pad')}
      ${panel(users?`<div class="table-wrap"><table><thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Action</th></tr></thead><tbody>${users.map(x=>`<tr><td>${h(x.email)}</td><td>${badge(roleLabels[x.role]||x.role,x.role==='owner'?'green':'')}</td><td>${x.role==='owner'?'<span class="muted">Protected</span>':action('Remove role','remove-user','danger small',`data-id="${h(x.email)}"`)}</td></tr>`).join('')}</tbody></table></div>`:empty('Loading users…','The owner role cannot be removed.','users'))}</div>`;
  }
  function backupScreen(){
    const releases=history?.releases;
    return heading('Backup & restore','Download a copy of the content or restore a previous release into the draft.')
      +`<div class="stack">${panel(`<h2>Content backup</h2><p class="subcopy">The JSON backup includes saved pages, projects, settings and file references. Uploaded images and PDFs stay in Media Library and can be downloaded there. Sign-in roles are separate.</p>
      <div class="backup-actions"><a class="btn secondary" href="/api/admin/backup" download>Download JSON backup</a></div>
      <form class="file-picker" id="restore-form"><div class="field"><label for="backup-upload">Restore a content backup</label><input id="backup-upload" type="file" accept=".json,application/json" required></div><button class="btn primary" type="submit">Restore to draft</button></form>`,'pad')}
      ${panel(`<div class="editor-head"><div><h2>Published releases</h2><p>Restoring changes the draft. Preview and publish when ready.</p></div></div>${releases?.length?`<div class="table-wrap"><table><thead><tr><th scope="col">Release</th><th scope="col">Published (IST)</th><th scope="col">Note</th><th scope="col">Action</th></tr></thead><tbody>${releases.map(x=>`<tr><td><strong>Release ${x.release_id}</strong> ${x.release_id===m().release?badge('Current','green'):''}</td><td>${h(date(x.published_at))}</td><td>${h(x.note)}<br><span class="muted">${h(x.actor_email)}</span></td><td>${action('Restore to draft','restore-release','ghost small',`data-id="${x.release_id}"`)}</td></tr>`).join('')}</tbody></table></div>`:empty('Loading releases…','The original website is retained as Release 0.','backup')}`)}</div>`;
  }
  function previewScreen(){
    const src='/admin/preview/?revision='+m().draftRevision;
    return heading('Preview & publish','Review the saved draft on a desktop or phone layout. Publishing replaces the content visitors see.')
      +`<div class="stack">${dirty?`<div class="inline-note">You have unsaved edits. The preview shows Draft ${m().draftRevision}. ${action('Save & refresh','preview','secondary small')}</div>`:''}
      <div class="preview-actions">${action('Desktop','device','ghost small',`data-id="desktop" aria-pressed="${device==='desktop'}"`)}${action('Phone','device','ghost small',`data-id="phone" aria-pressed="${device==='phone'}"`)}
      <a class="btn ghost small" href="${src}" target="_blank" rel="noopener">Open full preview ↗</a><a class="btn ghost small" href="/" target="_blank" rel="noopener">Compare published site ↗</a></div>
      <div class="preview-shell ${device==='phone'?'phone':''}" id="preview-shell"><iframe id="preview-frame" src="${src}" title="Saved draft website preview"></iframe></div></div>`;
  }
  function pinLink(){
    const picker=$('pin-picker'),external=$('pin-external');if(!picker||!external)return;
    const lat=get(picker.dataset.latPath),lng=get(picker.dataset.lngPath);
    const valid=Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=85&&Math.abs(lng)<=180;
    external.hidden=!valid;if(valid)external.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(lat+','+lng);
  }
  function teardownMap(){if(map){map.remove();map=null;mapKey='';}}
  function drawPin(){
    const picker=$('pin-picker');pinLink();
    if(!picker||!window.L)return;
    const latPath=picker.dataset.latPath,lngPath=picker.dataset.lngPath;
    const coords=()=>[get(latPath),get(lngPath)];
    const good=xy=>xy.every(Number.isFinite)&&Math.abs(xy[0])<=85&&Math.abs(xy[1])<=180;
    const initial=coords(),key=latPath+';'+lngPath;
    map=L.map(picker,{scrollWheelZoom:false}).setView(good(initial)?initial:[22.1,72.9],good(initial)?12:7);mapKey=key;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
    const marker=L.marker(good(initial)?initial:[22.1,72.9],{draggable:true});
    if(good(initial))marker.addTo(map);
    function usePoint(p){
      const xy=[Number(p.lat.toFixed(6)),Number(p.lng.toFixed(6))];
      set(latPath,xy[0]);set(lngPath,xy[1]);
      $(fieldID(latPath)).value=xy[0];$(fieldID(lngPath)).value=xy[1];
      marker.setLatLng(xy).addTo(map);pinLink();
    }
    map.on('click',e=>usePoint(e.latlng));marker.on('dragend',()=>usePoint(marker.getLatLng()));
    picker.addEventListener('coordinates-updated',()=>{
      if(mapKey!==key)return;const xy=coords();
      if(good(xy)){marker.setLatLng(xy).addTo(map);map.setView(xy,Math.max(11,map.getZoom()));}
      else if(map.hasLayer(marker))map.removeLayer(marker);
    });
  }
  function render(){
    if(!state)return;
    teardownMap();
    const views={dashboard,pages:pagesScreen,footer:footerScreen,seo:seoScreen,settings:settingsScreen,media:mediaScreen,users:usersScreen,activity:activityScreen,backup:backupScreen,preview:previewScreen};
    main().innerHTML=views[screen]?views[screen]():recordScreen(targetFor());main().setAttribute('aria-busy','false');
    drawPin();
    $('preview-frame')?.addEventListener('load',async()=>{
      if(screen!=='preview')return;
      try{const latest=await api('state');if(latest.meta.draftRevision===m().draftRevision){state.meta=latest.meta;updateWorkflow();}}
      catch(error){notice(error.message,true);}
    });
  }
  function renderRecords(){
    const key=targetFor();
    if(!$('record-list')||!models[key])return;
    teardownMap();$('record-list').innerHTML=recordList(key);$('record-editor').innerHTML=recordEditor(key);drawPin();
  }

  function newRecord(key){
    const base={id:'local@'+crypto.randomUUID(),visible:true,order:(Math.max(0,...draft[key].map(x=>x.order))+1)};
    const add={
      projects:{title:'',client:'',year:today().slice(0,4),status:'Ongoing',service:draft.services.find(x=>x.visible)?.id||'',location:'',city:'',district:'',state:'Gujarat',scope:'',description:'',pinMode:'none',pinLat:null,pinLng:null,pinLabel:'',precision:'site',cover:'',alt:'',photos:[],featured:false,featureOrder:100,metaTitle:'',metaDescription:''},
      services:{name:'',short:'',intro:'',text:'',scope:[],art:'substations',cover:'',alt:'',metaTitle:'',metaDescription:''},
      gallery:{title:'',description:'',media:'',alt:''},clients:{name:'',description:'',logo:''},documents:{title:'',description:'',file:''},
      updates:{title:'',date:today(),body:'',photo:'',alt:''},team:{name:'',role:'',group:'Engineering',experience:'',initials:'',photo:''},
      machinery:{name:'',quantity:1},values:{name:'',description:''},
    };
    const row={...base,...add[key]};draft[key].push(row);chosen[key]=row.id;filter='';statusFilter='all';editTab='details';dirty=true;updateWorkflow();render();
    main().querySelector('#editor-form input:not([readonly])')?.focus();
  }
  function finalized(){
    const content=structuredClone(draft),ids={};
    for(const [key,model] of Object.entries(models)){
      const used=new Set(content[key].filter(x=>!x.id.startsWith('local@')).map(x=>x.id));ids[key]={};
      for(const row of content[key]){
        if(!row.id.startsWith('local@'))continue;
        const name=String(row[model.name]||'').trim();
        if(!name)throw new Error('Enter the name for every new '+model.singular+' before saving.');
        const core=slug(name)||model.singular.replace(/ /g,'-');let id=core,i=2;
        while(used.has(id))id=core+'-'+i++;
        used.add(id);ids[key][row.id]=id;row.id=id;
      }
    }
    for(const row of content.projects)if(ids.services[row.service])row.service=ids.services[row.service];
    return {content,ids};
  }
  async function save({quiet=false}={}){
    if(!dirty)return true;
    if(busy)return false;
    if($('editor-form')&&!$('editor-form').reportValidity()){notice('Complete the required fields before saving.',true);return false;}
    setBusy(true);
    try{
      const {content,ids}=finalized();
      const data=await api('draft',{method:'PUT',json:{draftRevision:m().draftRevision,content}});
      for(const [key,id] of Object.entries(chosen))if(ids[key]?.[id])chosen[key]=ids[key][id];
      attachState(data);render();
      if(!quiet)notice('Draft saved. The published website has not changed.');
      return true;
    }catch(error){notice(error.message,true);return false;}
    finally{setBusy(false);}
  }
  async function showPreview(){
    if(dirty&&!await save({quiet:true}))return;
    if(screen==='preview')render();else navigate('preview');
  }
  function confirm(title,copy,button,withNote=false){
    const dlg=$('confirm-dialog');
    $('dialog-title').textContent=title;$('dialog-copy').textContent=copy;$('dialog-confirm').textContent=button;
    $('dialog-extra').innerHTML=withNote?`<label for="release-note" class="field-label">Release note (optional)</label><input class="dialog-note" id="release-note" maxlength="180" value="${h(publishNote)}" placeholder="For example, Updated project photos">`:'';
    dlg.returnValue='cancel';dlg.showModal();
    return new Promise(resolve=>dlg.addEventListener('close',()=>resolve({accepted:dlg.returnValue==='confirm',note:$('release-note')?.value||''}),{once:true}));
  }
  async function publish(){
    if(!state.user.canPublish||busy)return;
    if(dirty&&!await save({quiet:true}))return;
    if(!m().hasChanges){notice('There are no changes to publish.');return;}
    if(!m().reviewed){
      try{const latest=await api('state');if(latest.meta.draftRevision===m().draftRevision){state.meta=latest.meta;updateWorkflow();}}
      catch(error){notice(error.message,true);return;}
      if(!m().reviewed){notice('Open the saved draft preview before publishing.');await showPreview();return;}
    }
    const answer=await confirm('Publish website changes?','Draft '+m().draftRevision+' will become the new published content. Website access stays the same.','Publish changes',true);
    if(!answer.accepted)return;
    publishNote=answer.note;setBusy(true);
    try{const data=await api('publish',{method:'POST',json:{draftRevision:m().draftRevision,note:answer.note}});attachState(data);publishNote='';render();notice('Release '+m().release+' published.');if(screen==='dashboard')loadHistory(screen);}
    catch(error){notice(error.message,true);}
    finally{setBusy(false);}
  }
  async function restore(source){
    if(!owner()||busy)return;
    const decision=await confirm('Restore to draft?','This will replace the current draft'+(dirty?' and discard unsaved edits':'')+'. The published website will stay as it is.','Restore draft');
    if(!decision.accepted)return;
    setBusy(true);
    try{attachState(await api('restore',{method:'POST',json:{draftRevision:m().draftRevision,...source}}));chosen={};render();notice('Draft restored. Preview it before publishing.');}
    catch(error){notice(error.message,true);}
    finally{setBusy(false);}
  }

  document.addEventListener('click',async event=>{
    if(event.target.closest('#admin-nav a'))sidebar(false);
    const btn=event.target.closest('[data-action]');
    if(!btn||btn.disabled||!state||busy)return;
    const {action:kind,id}=btn.dataset,key=targetFor();
    switch(kind){
      case 'save': await save();break;
      case 'preview': await showPreview();break;
      case 'publish': await publish();break;
      case 'add': newRecord(key);break;
      case 'select': chosen[key]=id;editTab='details';renderRecords();break;
      case 'edit-tab': editTab=id;renderRecords();break;
      case 'page-select': page=id;render();break;
      case 'seo-select': seoPage=id;render();break;
      case 'team-tab': teamTab=id;filter='';render();break;
      case 'device':
        device=id;$('preview-shell')?.classList.toggle('phone',id==='phone');
        document.querySelectorAll('[data-action="device"]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.id===id)));break;
      case 'history-refresh': await loadHistory(screen);break;
      case 'remove': {
        const row=draft[key].find(x=>x.id===chosen[key]);if(!row||!owner()&&!row.id.startsWith('local@'))break;
        if(key==='services'&&draft.projects.some(p=>p.service===row.id)){notice('Reassign the projects using this service before removing it.',true);break;}
        const decision=await confirm('Remove this '+models[key].singular+'?',labelFor(row)+' will be removed from the draft. The published site will change only after you publish.','Remove from draft');
        if(decision.accepted){draft[key]=draft[key].filter(x=>x.id!==row.id);chosen[key]=draft[key][0]?.id||null;dirty=true;updateWorkflow();render();}
        break;
      }
      case 'archive':{
        const x=state.media.find(m=>m.id===id);if(!x||busy)break;
        try{state.media=await api('media',{method:'PATCH',json:{id,archived:!x.archived}});render();notice(x.archived?'File restored.':'File archived. Existing published links still work.');}
        catch(error){notice(error.message,true);}break;
      }
      case 'remove-user':{
        const decision=await confirm('Remove website role?','This account will no longer be able to edit or publish content.','Remove role');
        if(decision.accepted)try{users=await api('users',{method:'PUT',json:{email:id,role:'remove'}});render();notice('Role removed.');}catch(error){notice(error.message,true);}
        break;
      }
      case 'restore-release':await restore({release:Number(id)});break;
    }
  });
  function applyField(el){
    const {path,kind}=el.dataset;if(!path||kind==='slug'||!draft||busy)return;
    let value=el.value;
    if(kind==='check')value=el.checked;
    if(kind==='number')value=el.value===''?null:Number(el.value);
    if(kind==='lines')value=el.value.split('\n').map(x=>x.trim()).filter(Boolean);
    if(kind==='image-check'){
      const set=new Set(get(path)||[]);if(el.checked)set.add(value);else set.delete(value);value=[...set];
    }
    set(path,value);
    if(/\.pinMode$/.test(path)){
      const prefix=path.slice(0,-'.pinMode'.length),row=get(prefix);
      const original=state.originalPins[row.id]?.[0];
      if(value==='custom'&&row.pinLat===null&&row.pinLng===null&&original){
        row.pinLat=original.lat;row.pinLng=original.lng;row.pinLabel=original.label;row.precision=original.precision;
      }
      renderRecords();return;
    }
    if(/\.(pinLat|pinLng|officeLat|officeLng)$/.test(path)){pinLink();if(document.activeElement!==el)$('pin-picker')?.dispatchEvent(new Event('coordinates-updated'));}
    if(/^(projects|services|team|gallery|clients|documents|updates|machinery|values)\.\d+\.(title|name|visible|status)$/.test(path)&&$('record-list')){
      const key=targetFor();$('record-list').innerHTML=recordList(key);
      const row=draft[key].find(x=>x.id===chosen[key]);if(row&&$('record-heading'))$('record-heading').textContent=labelFor(row);
    }
  }
  document.addEventListener('input',event=>{
    const el=event.target;
    if(el.id==='record-search'){filter=el.value;$('record-list').innerHTML=recordList(targetFor());return;}
    if(el.id==='media-search'){mediaFilter=el.value;$('media-grid').innerHTML=mediaGrid();return;}
    if(el.dataset.path&&el.tagName!=='SELECT'&&el.type!=='checkbox')applyField(el);
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    if(el.id==='status-filter'){statusFilter=el.value;$('record-list').innerHTML=recordList(targetFor());return;}
    if(el.dataset.path&&(el.tagName==='SELECT'||el.type==='checkbox'))applyField(el);
    if(el.dataset.path&&/\.(pinLat|pinLng|officeLat|officeLng)$/.test(el.dataset.path))$('pin-picker')?.dispatchEvent(new Event('coordinates-updated'));
  });
  document.addEventListener('submit',async event=>{
    const formId=event.target.id;
    if(!['upload-form','role-form','restore-form','editor-form'].includes(formId))return;
    event.preventDefault();
    if(formId==='editor-form'){await save();return;}
    if(formId==='restore-form'){
      const file=$('backup-upload').files[0];if(!file)return;
      if(file.size>1048576){notice('Choose a JSON backup smaller than 1 MB.',true);return;}
      let backup;try{backup=JSON.parse(await file.text());}catch{notice('That file is not a valid JSON backup.',true);return;}
      await restore({backup});return;
    }
    if(busy)return;
    setBusy(true);const button=event.submitter;
    if(button)button.disabled=true;
    try{
      if(formId==='upload-form'){
        const file=$('media-upload').files[0];if(!file)return;
        const max=file.type==='application/pdf'?16:8;
        if(file.size>max*1024*1024)throw new Error('Choose a file smaller than '+max+' MB.');
        const {ticket,url}=await api('media/upload',{method:'POST',json:{name:file.name,type:file.type,size:file.size,originalFile:$('original-media')?.value||''}});
        const data=new FormData();
        data.append('cacheControl','60');
        data.append('',file);
        const sent=await fetch(url,{method:'PUT',headers:{'x-upsert':'false'},body:data,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!sent.ok)throw new Error('The file did not reach storage. Check the connection and try again.');
        const x=await api('media/upload',{method:'PUT',json:{ticket}});
        state.media.unshift(x);render();notice('File uploaded. Select it in a content editor.');
      }else{
        users=await api('users',{method:'PUT',json:{email:$('user-email').value,role:$('user-role').value}});
        render();notice('Website role saved.');
      }
    }catch(error){notice(error.message,true);}
    finally{if(button)button.disabled=false;setBusy(false);}
  });
  $('sidebar-toggle').addEventListener('click',()=>sidebar($('sidebar-toggle').getAttribute('aria-expanded')!=='true'));
  $('sidebar-scrim').addEventListener('click',()=>{sidebar(false);$('sidebar-toggle').focus();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open')){sidebar(false);$('sidebar-toggle').focus();}});
  window.addEventListener('hashchange',()=>{if(state)changeScreen(location.hash.slice(1));});
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  (async()=>{
    const startup=new AbortController();
    const deadline=setTimeout(()=>startup.abort(),15000);
    try{attachState(await api('state',{signal:startup.signal}));const id=location.hash.slice(1);changeScreen(Object.hasOwn(titleFor,id)&&(!['users','backup'].includes(id)||owner())?id:'dashboard');}
    catch(error){
      main().setAttribute('aria-busy','false');
      const expired=error.code==='SIGN_IN';
      const message=startup.signal.aborted?'The dashboard took too long to load. Please retry.':error.message;
      const button=expired?'<a class="btn primary" href="/admin/login">Sign in again</a>':'<a class="btn primary" href="/admin">Retry</a>';
      main().innerHTML=panel(`<div class="empty" role="alert"><strong>Admin could not load</strong><p>${h(message)}</p>${button}</div>`);
    }
    finally{clearTimeout(deadline);}
  })();
})();
