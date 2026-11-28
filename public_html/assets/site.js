'use strict';
(() => {
  const data = window.DC_DATA;
  if (!data) return;
  const $ = id => document.getElementById(id);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const header = $('site-header');
  const menuToggle = $('menu-toggle');
  const mobileMenu = $('mobile-menu');
  const company = data.company;
  const locations = data.locations;
  let expandedMap = false;
  const canPlot = point => point && Number.isFinite(point.lat) && Number.isFinite(point.lng);
  const pointFor = project => project.locationKeys.map(key => locations[key]).filter(canPlot);
  const mapsSearch = query => 'https://www.google.com/maps/search/?' + new URLSearchParams({api:'1',query});
  const mapsDirections = point => 'https://www.google.com/maps/dir/?' + new URLSearchParams({api:'1',destination:point.lat+','+point.lng,travelmode:'driving'});

  function setMenu(open) {
    mobileMenu.hidden = !open;
    menuToggle.setAttribute('aria-expanded',String(open));
    menuToggle.setAttribute('aria-label',open ? 'Close navigation' : 'Open navigation');
    header.classList.toggle('menu-active',open);
    document.body.classList.toggle('menu-open',open || expandedMap);
  }
  menuToggle.addEventListener('click',() => setMenu(mobileMenu.hidden));
  mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click',() => setMenu(false)));
  document.addEventListener('keydown',event => {
    if (event.key==='Escape') {
      if (!mobileMenu.hidden) {setMenu(false);menuToggle.focus();}
      if (expandedMap) toggleMapExpansion(false);
    }
    if(event.key==='Tab' && expandedMap) {
      const frame=$('project-map-frame');
      const controls=[...frame.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"]')].filter(el=>!el.hidden);
      const first=controls[0],last=controls.at(-1);
      if(first && (document.activeElement===frame || !frame.contains(document.activeElement))) {event.preventDefault();(event.shiftKey?last:first).focus();}
      else if(event.shiftKey && document.activeElement===first) {event.preventDefault();last.focus();}
      else if(!event.shiftKey && document.activeElement===last) {event.preventDefault();first.focus();}
    }
    if (event.key==='Tab' && !mobileMenu.hidden) {
      const links=[...mobileMenu.querySelectorAll('a')];
      if (event.shiftKey && document.activeElement===menuToggle) {event.preventDefault();links.at(-1).focus();}
      else if (!event.shiftKey && document.activeElement===links.at(-1)) {event.preventDefault();menuToggle.focus();}
    }
  });
  window.addEventListener('resize',() => {
    if(innerWidth>1000 && !mobileMenu.hidden)setMenu(false);
  },{passive:true});
  document.querySelectorAll('[data-year]').forEach(el => {el.textContent=String(new Date().getFullYear());});

  function element(tag,className,text) {
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function markerIcon(point,count=1,office=false) {
    const area=point.precision!=='site';
    return element('span','dc-map-pin'+(area?' is-area':'')+(office?' is-office':''),office?'DC':String(count));
  }
  function popup(point,projects=[],office=false) {
    const root=element('div','map-popup');
    root.append(element('p','popup-label',office?'Office · Building location':point.precision==='site'?'Facility location':'Work area · '+point.pointLabel));
    root.append(element('h3','',office?company.name:point.label));
    if(office) {
      root.append(element('p','',company.address));
      const contact=element('a','popup-action','Office details ↗');contact.href='contact.html#office';root.append(contact);
    } else {
      const list=element('ul','popup-projects');
      projects.forEach(project => {
        const item=element('li');const link=element('a','',project.title);link.href=project.url;
        item.append(link,element('small','',project.status+' · '+project.year+' · '+project.client));list.append(item);
      });
      root.append(list);
    }
    const exact=point.precision==='site';
    const action=element('a','popup-action',exact?'Get directions ↗':'Find site in Google Maps ↗');
    action.href=exact?mapsDirections(point):mapsSearch(point.query);
    action.target='_blank';action.rel='noopener noreferrer';root.append(action);
    if(!exact)root.append(element('p','popup-notice','Area pin. Contact our team for the precise site entrance.'));
    return root;
  }
  async function createMap(container,errorElement) {
    if(window.DCMaps)return window.DCMaps.open(container,data.map,errorElement);
    const loading=container.querySelector('.map-loading');
    if(loading)loading.textContent='Interactive map unavailable. Use the location link or project list.';
    if(errorElement)errorElement.hidden=false;
    return null;
  }

  let projectMap=null,projectReady=null,projectPoints=[];
  let filteredProjects=[...data.projects];
  const markerByProject=new Map();
  function fitMapToLayers() {
    if(projectMap&&$('projects-workspace')?.dataset.view==='map')projectMap.fit(projectPoints,11,42,!reduceMotion);
  }
  function renderProjectPins() {
    const count=filteredProjects.filter(project => pointFor(project).length>0).length;
    if($('mapped-count'))$('mapped-count').textContent=count+' of '+filteredProjects.length+' projects have a location pin';
    if(!projectMap)return;
    projectMap.clearPins();markerByProject.clear();projectPoints=[];
    const groups=new Map();
    filteredProjects.forEach(project => pointFor(project).forEach(point => {
      const key=point.lat.toFixed(5)+','+point.lng.toFixed(5);
      if(!groups.has(key))groups.set(key,{point,projects:[]});
      const group=groups.get(key);if(!group.projects.some(item=>item.id===project.id))group.projects.push(project);
    }));
    groups.forEach(group => {
      const marker=projectMap.addPin(group.point,{
        icon:markerIcon(group.point,group.projects.length),title:group.point.label,
        popup:popup(group.point,group.projects),
        select:()=>{
          document.querySelectorAll('.work-card.is-selected').forEach(card=>card.classList.remove('is-selected'));
          group.projects.forEach(project=>document.querySelector('[data-project-id="'+project.id+'"]')?.classList.add('is-selected'));
        },
      });
      projectPoints.push(group.point);
      group.projects.forEach(project=>{if(!markerByProject.has(project.id))markerByProject.set(project.id,{marker,point:group.point});});
    });
    fitMapToLayers();
  }
  function ensureProjectMap() {
    if(projectReady)return projectReady;
    const container=$('project-map');
    if(!container)return Promise.resolve(null);
    projectReady=createMap(container,$('project-map-error')).then(map=>{
      projectMap=map;
      renderProjectPins();
      return map;
    });
    return projectReady;
  }
  function setProjectView(view,updateUrl=true) {
    const workspace=$('projects-workspace');if(!workspace)return;
    workspace.dataset.view=view;
    $('view-list').setAttribute('aria-pressed',String(view==='list'));
    $('view-map').setAttribute('aria-pressed',String(view==='map'));
    if(view==='map')requestAnimationFrame(async()=>{
      const map=await ensureProjectMap();
      if(workspace.dataset.view==='map'){map?.resize();fitMapToLayers();}
    });
    if(updateUrl && location.protocol!=='file:') {
      const url=new URL(location.href);url.searchParams.set('view',view);history.replaceState(null,'',url);
    }
  }
  function toggleMapExpansion(force) {
    const frame=$('project-map-frame');if(!frame)return;
    expandedMap=typeof force==='boolean'?force:!expandedMap;
    frame.classList.toggle('is-expanded',expandedMap);
    $('map-expand').setAttribute('aria-expanded',String(expandedMap));
    $('map-expand').setAttribute('aria-label',expandedMap?'Close expanded map':'Expand map');
    document.body.classList.toggle('menu-open',expandedMap);
    if(expandedMap){frame.setAttribute('tabindex','-1');frame.focus();}
    else $('map-expand').focus();
    requestAnimationFrame(()=>projectMap?.resize());
  }
  function initProjects() {
    if(!$('projects-workspace'))return;
    const search=$('project-search'),service=$('project-service');
    const params=new URLSearchParams(location.search);
    if(data.services.some(item=>item.id===params.get('service')))service.value=params.get('service');
    let selectedStatus=['Ongoing','Completed'].includes(params.get('status'))?params.get('status'):'All';
    search.value=params.get('q')||'';
    const cards=[...document.querySelectorAll('#project-list [data-project-id]')];
    function filter() {
      const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      filteredProjects=data.projects.filter(project=>{
        const text=[project.title,project.scope,project.location,project.client,project.year].join(' ').toLowerCase();
        return (selectedStatus==='All'||project.status===selectedStatus) && (service.value==='All'||project.service===service.value) && words.every(word=>text.includes(word));
      });
      const visible=new Set(filteredProjects.map(project=>project.id));cards.forEach(card=>{card.hidden=!visible.has(card.dataset.projectId);});
      $('no-results').hidden=filteredProjects.length>0;
      $('project-result-count').textContent=filteredProjects.length+' '+(filteredProjects.length===1?'project':'projects');
      document.querySelectorAll('[data-project-status]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.projectStatus===selectedStatus)));
      renderProjectPins();
    }
    search.addEventListener('input',filter);service.addEventListener('change',filter);
    document.querySelectorAll('[data-project-status]').forEach(button=>button.addEventListener('click',()=>{selectedStatus=button.dataset.projectStatus;filter();}));
    $('reset-project-filters').addEventListener('click',()=>{selectedStatus='All';service.value='All';search.value='';filter();search.focus();});
    $('view-list').addEventListener('click',()=>setProjectView('list'));
    $('view-map').addEventListener('click',()=>setProjectView('map'));
    $('fit-project-map').addEventListener('click',fitMapToLayers);
    $('map-expand').addEventListener('click',()=>toggleMapExpansion());
    document.querySelectorAll('[data-locate]').forEach(button=>button.addEventListener('click',()=>{
      const project=data.projects.find(item=>item.id===button.dataset.locate);if(!project)return;
      setProjectView('map');
      requestAnimationFrame(async()=>{
        const map=await ensureProjectMap();
        if($('projects-workspace')?.dataset.view!=='map')return;
        const item=markerByProject.get(project.id);
        if(item&&map){map.setView(item.point,item.point.precision==='site'?14:11,!reduceMotion);item.marker.open();}
        else $('project-result-count').textContent=map?'Open the project details for location information.':'Interactive map unavailable. Open the project details for directions.';
        if(innerWidth<=900)$('project-map-frame').scrollIntoView({block:'center',behavior:reduceMotion?'auto':'smooth'});
      });
    }));
    filter();
    const view=params.get('view');
    setProjectView(['list','map'].includes(view)?view:innerWidth>900&&data.map.provider!=='google'?'map':'list',false);
  }
  initProjects();

  async function initLocationMap(container) {
    const shell=container.closest('[data-map-shell]');
    const error=shell?.querySelector('.map-fallback');
    const keys=container.dataset.locationMap.split(',');
    const points=keys.map(key=>locations[key]).filter(canPlot);
    const map=await createMap(container,error);if(!map)return;
    const office=container.dataset.office==='true';
    points.forEach(point=>map.addPin(point,{icon:markerIcon(point,1,office),office,title:point.label,popup:popup(point,[],office)}));
    map.fit(points,points.every(p=>p.precision==='site')?15:11,45,false);
    requestAnimationFrame(()=>map.resize());
  }
  const locationMaps=[...document.querySelectorAll('[data-location-map]')];
  if('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){observer.unobserve(entry.target);initLocationMap(entry.target);}}),{rootMargin:'180px'});
    locationMaps.forEach(container=>observer.observe(container));
  } else locationMaps.forEach(initLocationMap);

  const enquiry=$('enquiry-form');
  if(enquiry) {
    const phone=$('enquiry-phone');
    phone.addEventListener('input',()=>phone.setCustomValidity(''));
    function message() {
      return 'Civil Project Enquiry\n\nName: '+$('enquiry-name').value.trim()+'\nPhone: '+phone.value.trim()+($('enquiry-email').value.trim()?'\nEmail: '+$('enquiry-email').value.trim():'')+'\nService: '+$('enquiry-service').value+'\n\nProject details:\n'+$('enquiry-message').value.trim();
    }
    function valid() {
      phone.setCustomValidity(/^[+\d\s().-]{7,25}$/.test(phone.value.trim())?'':'Please enter a valid phone number.');
      return enquiry.reportValidity();
    }
    enquiry.addEventListener('submit',event=>{
      event.preventDefault();if(!valid())return;
      const url='https://wa.me/'+company.whatsapp+'?text='+encodeURIComponent(message());
      window.open(url,'_blank','noopener,noreferrer');
      $('enquiry-status').textContent='Review and send your enquiry in WhatsApp.';
    });
    $('email-enquiry').addEventListener('click',()=>{
      if(!valid())return;
      location.href='mailto:'+company.email+'?subject='+encodeURIComponent('Civil project enquiry — '+$('enquiry-service').value)+'&body='+encodeURIComponent(message());
      $('enquiry-status').textContent='Review and send your enquiry in your email app.';
    });
  }
})();
