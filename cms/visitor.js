import { Model } from './model.js';
import { SEED, ORIGINAL_PROJECT_PINS, ORIGINAL_LOCATIONS, MAP_CONFIG, ARTWORK } from './content.js';

export const Visitor = (() => {
  const {visible,builtins,pageKeys} = Model;
  const h = value => String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const multiline = value => h(value).replace(/\n/g,'<br>');
  const paragraphs = value => value?value.split(/\n{2,}/).map(s=>'<p>'+multiline(s)+'</p>').join(''):'';
  const paths={home:'',about:'about.html',services:'services.html',projects:'projects.html',clients:'clients.html',resources:'resources.html',contact:'contact.html',gallery:'gallery.html',updates:'updates.html'};
  const SVG = {right:'M4 12h15M13 5l7 7-7 7',diag:'M5 19 19 5M5 5h14v14',down:'M12 4v15m-7-6 7 7 7-7',up:'M12 20V5m-7 6 7-7 7 7'};
  const arrow = (kind='right') => '<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="'+SVG[kind]+'"/></svg>';
  const button=(name,href,cls='',download=false)=>`<a class="pill ${cls}" href="${h(href)}"${download?' download':''}>${h(name)} ${arrow(download?'down':'diag')}</a>`;
  const link=(name,href)=>`<a class="text-link" href="${h(href)}">${h(name)} ${arrow()}</a>`;
  const mediaUrl = (id,preview) => !id?'':builtins[id]?.asset || (preview?'/admin/media/':'/media/')+encodeURIComponent(id);
  const photo = (id,alt,v,cls='') => id?`<img class="${cls}" src="${h(mediaUrl(id,v.preview))}" alt="${h(alt)}" loading="lazy" decoding="async">`:'';
  const titleId = (p)=>'project-'+p.id+'.html';
  const serviceId = (s)=>'service-'+s.id+'.html';
  const mapUrl=(q)=>'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:q});
  const count=(xs,status)=>xs.filter(x=>x.status===status).length;
  const status=(p)=>`<span class="status-tag ${p.status.toLowerCase()}"><span aria-hidden="true"></span>${h(p.status)}</span>`;
  const show = (v,key)=>v.d.pages[key].visible;
  function displayPage(v,key){
    const p=v.d.pages[key];
    if(key!=='resources'||v.d.sections.machinery)return p;
    const original=SEED.pages.resources;
    return {...p,
      title:p.title===original.title?'Company resources':p.title,
      lead:p.lead===original.lead?'Explore our company profile and project experience.':p.lead,
    };
  }
  const sectionHead=(heading,label='',action='')=>`<div class="section-heading plain"><div>${label?'<p class="eyebrow">'+h(label)+'</p>':''}<h2 class="display section-display">${h(heading)}</h2></div>${action}</div>`;
  function context(d,preview,origin){
    const prefix=preview?'/admin/preview/':'/';
    const u=(file='')=>prefix+file;
    const locations={};
    const company=d.company;
    if(d.pages.contact.visible&&d.sections.officeMap)locations.office={key:'office',label:company.officeLabel,lat:company.officeLat,lng:company.officeLng,precision:'site',pointLabel:'Office building location',query:company.officeQuery};
    const projects=visible(d.projects).map(p=>{
      let locationKeys=[];
      if(p.pinMode==='original'){
        locationKeys=ORIGINAL_PROJECT_PINS[p.id]||[];
        for(const key of locationKeys)if(ORIGINAL_LOCATIONS[key])locations[key]=ORIGINAL_LOCATIONS[key];
      }else if(p.pinMode==='custom'){
        const key='custom-'+p.id;
        locations[key]={key,label:p.pinLabel||p.location,lat:p.pinLat,lng:p.pinLng,precision:p.precision,pointLabel:p.precision==='site'?'Facility location':'Work area',query:[p.pinLabel||p.location,p.city,p.district,p.state].filter(Boolean).join(', ')};
        locationKeys=[key];
      }
      return {...p,locationKeys,url:u(titleId(p))};
    });
    const services=visible(d.services);
    const s=new Map(services.map(row=>[row.id,row]));
    const telephone=phone=>(phone.trim().startsWith('+')?'+':'')+phone.replace(/\D/g,'');
    const phones=[company.phone,company.phone2].filter(Boolean).map(phone=>({phone,tel:telephone(phone)}));
    const uniquePhones=phones.filter((p,i)=>phones.findIndex(other=>other.tel===p.tel)===i);
    const tel=uniquePhones[0].tel;
    return {d,u,company,preview,origin,projects,services,s,locations,tel,phones:uniquePhones};
  }
  const phoneLinks=v=>v.phones.map(p=>`<a href="tel:${h(p.tel)}">${h(p.phone)}</a>`).join('');
  function projectData(d,preview,origin){
    const v=context(d,preview,origin);
    const keys=['id','title','scope','location','client','year','status','service','locationKeys','url'];
    return {
      company:{name:v.company.name,address:v.company.address,whatsapp:v.company.whatsapp,email:v.company.email},
      projects:show(v,'projects')?v.projects.map(p=>Object.fromEntries(keys.map(key=>[key,p[key]]))):[],
      services:v.services.map(({id,name})=>({id,name})),locations:v.locations,map:MAP_CONFIG,
    };
  }
  function header(v,page){
    const c=v.company,navKeys=['home','about','services','projects','clients','resources','contact'].filter(key=>show(v,key));
    function item(key,mobile){
      const here=key===page?' aria-current="page"':'';
      return `<a href="${v.u(paths[key])}"${here}${key==='contact'&&!mobile?' class="pill nav-cta"':''}>${h(v.d.pages[key].label)}${mobile||key==='contact'?arrow('diag'):''}</a>`;
    }
    return `<a class="skip-link" href="#main">Skip to content</a>
      <header class="site-header" id="site-header"><div class="wrap header-inner"><a href="${v.u()}" class="brand" aria-label="${h(c.name)} home"></a>
        <nav class="primary-nav" aria-label="Primary navigation">${navKeys.map(k=>item(k,false)).join('')}</nav>
        <button class="menu-toggle" id="menu-toggle" aria-label="Open navigation" aria-expanded="false" aria-controls="mobile-menu"><span></span><span></span></button></div>
        <nav class="mobile-panel" id="mobile-menu" aria-label="Mobile navigation" hidden><div class="wrap mobile-links">${navKeys.map(k=>item(k,true)).join('')}<div class="mobile-contact"><span class="eyebrow">Contact our office</span>${phoneLinks(v)}<a href="mailto:${h(c.email)}">${h(c.email)}</a></div></div></nav></header>`;
  }
  function footer(v){
    const c=v.company,f=Model.hydrateContent(v.d).footer;
    const columns=1+Number(f.quickLinks)+Number(f.expertise)+Number(f.contact);
    return `<footer class="footer" id="site-footer"><div class="footer-top footer-top--${columns}">
      <div class="footer-brand"><a href="${v.u()}" class="brand" aria-label="${h(c.name)} home"></a><p>${h(c.identity)}.<br>${h(f.description)}</p></div>
      ${f.quickLinks?`<div><h2>${h(f.quickLinksLabel)}</h2><div class="footer-links">${pageKeys.filter(key=>show(v,key)).map(k=>`<a href="${v.u(paths[k])}">${h(v.d.pages[k].label)}</a>`).join('')}</div></div>`:''}
      ${f.expertise?`<div><h2>${h(f.expertiseLabel)}</h2><div class="footer-links">${v.services.map(s=>show(v,'services')?`<a href="${v.u(serviceId(s))}">${h(s.name)}</a>`:`<span>${h(s.name)}</span>`).join('')}</div></div>`:''}
      ${f.contact?`<div><h2>${h(f.contactLabel)}</h2><div class="footer-links">${phoneLinks(v)}<a class="wrap-anywhere" href="mailto:${h(c.email)}">${h(c.email)}</a>
        ${show(v,'contact')?`<a href="${v.u(v.d.sections.officeMap?'contact.html#office':'contact.html#contact-details')}">${h(c.address)}</a>`:`<span>${h(c.address)}</span>`}
        ${f.brochure&&c.brochure?`<a href="${h(mediaUrl(c.brochure,v.preview))}" download>${h(f.brochureLabel)} ${arrow('down')}</a>`:''}</div></div>`:''}
      </div><div class="footer-bottom"><span>© <span data-year>${new Date().getFullYear()}</span> ${h(f.copyrightText||c.name+'.')}</span><span>${h(f.tagline||c.tagline)}</span>${f.backToTop?`<a href="#top" class="back-top">Back to top ${arrow('up')}</a>`:''}</div></footer>`;
  }
  function layout(v,{page,title,body,desc='',maps=false,filename='',notFound=false}){
    const c=v.company;
    const metaTitle=(title===c.name?title:title+' | '+c.seoTitle);
    const preview=v.preview?`<div class="cms-preview-banner"><div class="wrap"><strong>Draft preview</strong><span>Changes are visible only in this preview.</span><a href="/admin">Back to Admin</a></div></div>`:'';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0e3852"><meta name="description" content="${h(desc||c.seoDescription)}"><title>${h(metaTitle)}</title>
      ${v.preview||notFound?'<meta name="robots" content="noindex,nofollow">':'<link rel="canonical" href="'+h(v.origin+'/'+filename)+'">'}
      <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg"><link rel="preload" href="/assets/fonts/dm-sans-700.ttf" as="font" type="font/ttf" crossorigin><link rel="stylesheet" href="/assets/base.css"><link rel="stylesheet" href="/assets/site.css">
      ${maps?'<link rel="stylesheet" href="/assets/vendor/leaflet.css"><script defer src="/assets/vendor/leaflet.js"></script><script defer src="/assets/visitor-maps.js"></script>':''}
      <script defer src="${v.u('assets/site-data.js')}"></script><script defer src="/assets/site.js"></script></head>
      <body id="top" data-page="${h(page)}">${preview}${header(v,page)}<main id="main">${body}</main>${footer(v)}
      <noscript><div class="noscript-note">Enable JavaScript for project filters and interactive maps.</div></noscript></body></html>`;
  }
  const intro=(v,key,label,title,lead,crumb='')=>`<section class="page-intro light"><div class="page-breadcrumb" aria-label="Breadcrumb"><a href="${v.u()}">Home</a><span aria-hidden="true">/</span>${crumb?`<a href="${v.u(paths[key])}">${h(v.d.pages[key].label)}</a><span aria-hidden="true">/</span><span>${h(crumb)}</span>`:`<span>${h(v.d.pages[key]?.label||label)}</span>`}</div>
    <p class="eyebrow">${h(label)}</p><h1 class="display">${multiline(title)}</h1>${lead?`<p class="page-lead">${h(lead)}</p>`:''}</section>`;
  function pageIntro(v,key,label){
    const p=displayPage(v,key);
    return intro(v,key,label,p.title,p.lead);
  }
  const extra=(p)=>p.body||p.secondary?`<section class="section visitor-text">${paragraphs(p.body)}${paragraphs(p.secondary)}</section>`:'';
  const cta=(v,title='Let’s discuss your civil works.')=>show(v,'contact')?`<section class="cta-strip dark"><div><p class="eyebrow">Work with us</p><h2 class="display">${h(title)}</h2></div>${button('Discuss your project',v.u('contact.html'))}</section>`:'';
  function director(v){
    const c=v.company,initials=c.directorName.split(/\s+/).filter(Boolean).map(x=>x[0]).filter(x=>/^[a-z]$/i.test(x)).slice(0,2).join('');
    return `<figure class="director-message"><div class="director-label"><span class="quote-mark" aria-hidden="true">“</span><h2>Our Director’s Message</h2></div><blockquote>${paragraphs(c.directorMessage)}</blockquote><figcaption><span class="director-initials" aria-hidden="true">${h(initials)}</span><span><strong>${h(c.directorName)}</strong><small>${h(c.directorRole)} · ${h(c.name)}</small></span></figcaption></figure>`;
  }
  function serviceCard(v,s,i,heading='h3'){
    const art=ARTWORK[s.art]||ARTWORK.substations;
    return `<article class="capability-card"><a href="${v.u(serviceId(s))}"><div class="capability-art" aria-hidden="true"><span>${String(i+1).padStart(2,'0')}</span>${s.cover?photo(s.cover,s.alt||s.name,v,'service-cover'):art}</div><div class="capability-info"><${heading}>${h(s.name)}</${heading}><p>${h(s.intro)}</p><span class="capability-action">View service ${arrow('diag')}</span></div></a></article>`;
  }
  function projectCard(v,p,compact=false){
    const locatable=p.locationKeys.some(k=>Number.isFinite(v.locations[k]?.lat));
    return `<article class="work-card ${compact?'compact':''}" data-project-id="${h(p.id)}" data-status="${h(p.status)}" data-service="${h(p.service)}">
      ${p.cover&&!compact?`<a class="work-card-photo" href="${h(p.url)}">${photo(p.cover,p.alt||p.title,v)}</a>`:''}
      <div class="work-card-top"><span class="eyebrow">${h(v.s.get(p.service)?.short||'Civil works')}</span>${status(p)}</div>
      <a href="${h(p.url)}" class="work-card-title"><h3 class="display">${h(p.title)}</h3></a>
      <p class="work-location">${h(p.location)}</p><p class="work-client">${h(p.client)} <span>· ${h(p.year)}</span></p>
      <div class="work-card-bottom"><a href="${h(p.url)}" class="small-link">View project ${arrow()}</a>${compact&&locatable?`<button type="button" class="locate-project small-link" data-locate="${h(p.id)}">Locate ${arrow('diag')}</button>`:''}</div></article>`;
  }
  function related(v,rows){
    if(!rows.length||!show(v,'projects'))return '';
    return `<section class="section light">${sectionHead('Related projects','',link('All projects',v.u('projects.html')))}<div class="work-grid">${rows.slice(0,3).map(p=>projectCard(v,p)).join('')}</div></section>`;
  }
  function mapPanel(v,keys,location,office=false){
    const pins=keys.map(k=>v.locations[k]).filter(p=>Number.isFinite(p?.lat));
    const query=pins[0]?.query||location;
    const external=`<a class="small-link" href="${h(mapUrl(query))}" target="_blank" rel="noopener noreferrer">Open in Google Maps ${arrow('diag')}</a>`;
    if(!pins.length)return `<div class="location-unavailable"><p class="eyebrow">${office?'Office':'Project'} location</p><h3>${h(location)}</h3><p>${office?'Use the address to find our office.':'Contact our team for the precise site location.'}</p>${external}</div>`;
    const caption=office?'Office building location.':pins[0].precision==='site'?'Facility location.':'Work-area pin. Contact our team for the precise site entrance.';
    return `<div class="location-map-shell" data-map-shell><div class="location-map" data-location-map="${h(pins.map(p=>p.key).join(','))}" data-office="${String(office)}" role="region" aria-label="${office?'Office':'Project'} location map"><div class="map-loading">Loading location map…</div></div><div class="map-fallback" hidden>Map tiles are unavailable. ${external}</div></div><div class="map-caption"><span>${caption}</span>${external}</div>`;
  }
  function clientGrid(v,rows,heading){
    const emblem='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M6 21V7h12v14M9 7V3h6v4m-5 14v-4h4v4M9 10h.01m3 0h.01m3 0h.01M9 13h.01m3 0h.01m3 0h.01"/></svg>';
    return `<ul class="client-directory-grid" role="list">${rows.map(x=>`<li class="client-card">
      <div class="client-card-mark" aria-hidden="true">${x.logo?photo(x.logo,'',v,'client-card-logo'):`<span class="client-card-emblem">${emblem}</span>`}</div>
      <${heading} class="client-card-name">${h(x.name)}</${heading}>${x.description?`<p>${h(x.description)}</p>`:''}
      </li>`).join('')}</ul>`;
  }
  function clientsPage(v){
    const rows=visible(v.d.clients);
    return pageIntro(v,'clients','Our clients')+extra(v.d.pages.clients)+`<section class="section light client-directory" aria-labelledby="client-directory-heading"><div class="section-heading plain"><h2 id="client-directory-heading" class="display section-display">Client directory</h2></div>
      ${rows.length?clientGrid(v,rows,'h3'):'<p class="client-empty">No clients are currently listed.</p>'}</section>${cta(v)}`;
  }
  function home(v){
    const c=v.company,p=v.d.pages.home,z=v.d.sections;
    const stats=[[c.experience,'Years of experience'],[count(v.projects,'Completed'),'Completed projects'],[count(v.projects,'Ongoing'),'Ongoing works']];
    if(z.team)stats.push([visible(v.d.team).length,'Team members']);
    const featured=v.projects.filter(x=>x.featured).sort((a,b)=>a.featureOrder-b.featureOrder||a.order-b.order).slice(0,3);
    const clients=visible(v.d.clients);
    return `<section class="hero${c.heroMedia?'':' hero-text-only'}">
      ${c.heroMedia?`<div class="hero-visual"><img class="hero-photo" src="${h(mediaUrl(c.heroMedia,v.preview))}" alt="${h(c.heroAlt)}" fetchpriority="high" width="475" height="557">${c.heroCaption?`<p class="hero-caption"><span>Site photo</span>${h(c.heroCaption)}</p>`:''}</div>`:''}
      <div class="wrap hero-inner"><p class="eyebrow hero-label">${h(c.identity)}</p><h1 class="display hero-title">${multiline(p.title)}</h1>${p.lead?`<p class="hero-lead">${h(p.lead)}</p>`:''}
      <div class="hero-actions">${show(v,'projects')?button('Explore projects',v.u('projects.html')):''}${show(v,'services')?button('View services',v.u('services.html'),'secondary'):''}</div></div></section>
      ${z.metrics?`<section class="metrics" aria-label="Company profile in numbers"><div class="wrap stats${z.team?'':' stats--three'}">${stats.map(([n,label])=>`<div class="stat"><strong>${n}</strong><span>${h(label)}</span></div>`).join('')}</div></section>`:''}
      ${z.company||z.director?`<section class="section company-story" id="company">${z.company?`<div class="company-copy"><p class="eyebrow">About Dhanaakshi</p><h2 class="display section-display">${h(c.tagline)}</h2>${paragraphs(p.body)}${paragraphs(p.secondary)}${show(v,'about')?link('Get to know us',v.u('about.html')):''}</div>`:''}${z.director?director(v):''}</section>`:''}
      ${z.services&&show(v,'services')?`<section class="section light capability-section" id="civil-services">${sectionHead('Civil construction services','What we build',link('All services',v.u('services.html')))}<div class="capability-grid">${v.services.map((s,i)=>serviceCard(v,s,i)).join('')}</div></section>`:''}
      ${z.featured&&featured.length&&show(v,'projects')?`<section class="section featured-section">${sectionHead('Featured civil works','Project portfolio',link('All projects',v.u('projects.html')))}<div class="work-grid">${featured.map(p=>projectCard(v,p)).join('')}</div></section>`:''}
      ${z.clients&&clients.length?`<section class="section light clients"><p class="eyebrow">Clients &amp; departments</p><h2 class="display section-display">Who we build for</h2>${clientGrid(v,clients,'h3')}${show(v,'clients')?`<div class="client-actions">${link('View all clients',v.u('clients.html'))}</div>`:''}</section>`:''}
      ${z.map&&show(v,'projects')?`<section class="section footprint dark"><div><p class="eyebrow">Project locations</p><h2 class="display section-display">Based in Surat.<br>Working across Gujarat.</h2><div class="location-tags">${c.regions.map(x=>`<span>${h(x)}</span>`).join('')}</div></div>${button('Explore the project map',v.u('projects.html?view=map'))}</section>`:''}
      ${cta(v)}`;
  }
  function about(v){
    const p=v.d.pages.about,z=v.d.sections,team=visible(v.d.team),values=visible(v.d.values);
    return pageIntro(v,'about','About us')+`<section class="editorial-section"><h2 class="display">Civil construction across Gujarat</h2><div class="editorial-copy">${paragraphs(p.body)}${paragraphs(p.secondary)}</div></section>
      ${z.missionVision?`<section class="section dark"><div class="two-col-text"><article><p class="eyebrow">Our mission</p><h2 class="display">Build for lasting service.</h2>${paragraphs(v.d.mission)}</article><article><p class="eyebrow">Our vision</p><h2 class="display">Engineering with integrity.</h2>${paragraphs(v.d.vision)}</article></div></section>`:''}
      ${z.values&&values.length?`<section class="section light"><p class="eyebrow">Our values</p><h2 class="display section-display">What drives us.</h2><div class="values-grid">${values.map((x,i)=>`<article><span class="eyebrow">${i+1}</span><h3>${h(x.name)}</h3><p>${h(x.description)}</p></article>`).join('')}</div></section>`:''}
      ${z.team&&team.length?`<section class="section dark" id="team">${sectionHead('Our people','Leadership · Engineering · Site supervision')}${Model.groups.map(g=>{
        const rows=team.filter(x=>x.group===g);return rows.length?`<h3 class="team-group-title">${h(g)}</h3><div class="team-grid">${rows.map(t=>`<article class="team-card">${t.photo?photo(t.photo,t.name,v,'team-photo'):`<span class="team-initials display" aria-hidden="true">${h(t.initials)}</span>`}<div><h4>${h(t.name)}</h4><p>${h(t.role)}</p>${t.experience?`<span>${h(t.experience)} of experience</span>`:''}</div></article>`).join('')}</div>`:'';
      }).join('')}</section>`:''}${z.aboutDirector?`<section class="section leadership-note">${director(v)}</section>`:''}${cta(v)}`;
  }
  function serviceDetail(v,s){
    return intro(v,'services','Our expertise',s.name,s.intro,s.name)+`<section class="editorial-section"><h2 class="display">Our capability.</h2><div class="editorial-copy">${paragraphs(s.text)}${photo(s.cover,s.alt||s.name,v,'detail-photo')}</div></section>
      ${s.scope.length?`<section class="section dark"><div class="scope-layout"><h2 class="display section-display">Scope of work.</h2><ul class="scope-list">${s.scope.map((x,i)=>`<li><span>${String(i+1).padStart(2,'0')}</span>${h(x)}</li>`).join('')}</ul></div></section>`:''}
      ${related(v,v.projects.filter(p=>p.service===s.id))}${cta(v)}`;
  }
  function projectsPage(v){
    const rows=[...v.projects].sort((a,b)=>(a.status!=='Ongoing')-(b.status!=='Ongoing')||a.order-b.order);
    return pageIntro(v,'projects','Project portfolio')+extra(v.d.pages.projects)+`<section class="project-browser light">
      <div class="project-toolbar"><div class="project-search"><label for="project-search" class="sr-only">Search projects, clients or locations</label><input id="project-search" type="search" placeholder="Search project, client or place…" autocomplete="off"></div>
        <label class="project-sector-select"><span class="sr-only">Filter by service</span><select id="project-service"><option value="All">All services</option>${v.services.map(s=>`<option value="${h(s.id)}">${h(s.name)}</option>`).join('')}</select></label>
        <div class="view-switch" role="group" aria-label="Project view"><button id="view-list" type="button" aria-pressed="true">List</button><button id="view-map" type="button" aria-pressed="false">Map</button></div></div>
      <div class="project-filter-row"><div class="project-filters" role="group" aria-label="Project status">${[['All','All projects',rows.length],['Ongoing','Ongoing',count(rows,'Ongoing')],['Completed','Completed',count(rows,'Completed')]].map(([key,label,n])=>`<button class="filter" type="button" data-project-status="${key}" aria-pressed="${key==='All'}">${label} <span>${n}</span></button>`).join('')}</div><p class="project-result-count" id="project-result-count" aria-live="polite">${rows.length} projects</p></div>
      <div class="projects-workspace" id="projects-workspace" data-view="list"><div class="project-list" id="project-list">${rows.map(p=>projectCard(v,p,true)).join('')}</div>
        <div class="no-results" id="no-results"${rows.length?' hidden':''}><h2 class="display">No matching projects.</h2><p>Try another project name, place, service or status.</p><button class="pill" id="reset-project-filters" type="button">Reset filters</button></div>
        <aside class="project-map-column" id="project-map-column" aria-label="Project locations"><div class="map-frame" id="project-map-frame"><div class="project-map" id="project-map" role="region" aria-label="Interactive project locations map"><div class="map-loading">Loading project locations…</div></div>
          <button class="map-expand" id="map-expand" type="button" aria-label="Expand map" aria-expanded="false">${arrow('diag')}</button><div class="map-fallback" id="project-map-error" hidden>Map tiles are unavailable. Project details remain available in the list.</div></div>
          <div class="map-caption"><span id="mapped-count">Project locations</span><button class="small-link" id="fit-project-map" type="button">Show all pins</button></div><p class="map-precision-note">Facility pins identify a named site. Work-area pins show a locality or region.</p></aside></div></section>${cta(v)}`;
  }
  function projectDetail(v,p){
    const s=v.s.get(p.service),place=[p.city,p.district,p.state].filter(Boolean).join(', ');
    return intro(v,'projects','Project profile',p.title,p.location,p.title)+`<section class="section project-profile"><div class="project-profile-top">${status(p)}<span class="eyebrow">${h(s?.name||'Civil works')}</span></div>
      <dl class="project-meta"><div><dt>Client / Department</dt><dd>${h(p.client)}</dd></div><div><dt>Location / Work area</dt><dd>${h(p.location)}${place?`<small>${h(place)}</small>`:''}</dd></div>
      <div><dt>${p.status==='Ongoing'?'Started':'Year'}</dt><dd>${h(p.year)}</dd></div><div><dt>Service</dt><dd>${s&&show(v,'services')?`<a href="${v.u(serviceId(s))}">${h(s.name)}</a>`:h(s?.name||'Civil works')}</dd></div></dl>
      <div class="project-scope"><h2 class="display">Scope of work</h2>${paragraphs(p.scope)}${paragraphs(p.description)}</div>${photo(p.cover,p.alt||p.title,v,'detail-photo')}</section>
      ${p.photos.length?`<section class="section light">${sectionHead('Project photos')}<div class="visitor-gallery">${p.photos.map((id,i)=>`<figure>${photo(id,p.title+' · site photograph '+(i+1),v)}</figure>`).join('')}</div></section>`:''}
      <section class="section light project-location-section">${sectionHead('Project location')}${mapPanel(v,p.locationKeys,p.location)}</section>${related(v,v.projects.filter(x=>x.id!==p.id&&x.service===p.service))}${cta(v,'Have a similar project in mind?')}`;
  }
  function resources(v){
    const z=v.d.sections,m=visible(v.d.machinery),docs=visible(v.d.documents);
    return pageIntro(v,'resources','Resources')+extra(v.d.pages.resources)+`
      ${z.documents&&docs.length?`<section class="section light"><div class="visitor-docs">${docs.map(x=>`<div class="download-panel"><div><p class="eyebrow">PDF document</p><h2 class="display">${h(x.title)}</h2><p>${h(x.description)}</p></div>${button('Download PDF',mediaUrl(x.file,v.preview),'',true)}</div>`).join('')}</div></section>`:''}
      ${z.machinery&&m.length?`<section class="section dark">${sectionHead('Plant & machinery','Owned resources')}<p class="equipment-intro">In-house resources supporting concrete production, formwork, dewatering and material handling.</p><table class="machinery-table"><thead><tr><th scope="col">Equipment / resource</th><th scope="col">Quantity</th></tr></thead><tbody>${m.map(x=>`<tr><th scope="row">${h(x.name)}</th><td>${x.quantity.toLocaleString('en-IN')}</td></tr>`).join('')}</tbody></table></section>`:''}
      ${show(v,'gallery')||show(v,'updates')?`<section class="section visitor-more">${show(v,'gallery')?link('Browse the site gallery',v.u('gallery.html')):''}${show(v,'updates')?link('Read company updates',v.u('updates.html')):''}</section>`:''}
      <section class="editorial-section"><h2 class="display">Project credentials.</h2><div class="editorial-copy"><p>Contact our team for work orders, completion certificates and references for tender or project evaluation.</p>${button('Request project credentials','mailto:'+v.company.email+'?subject=Project%20Credentials%20Request')}</div></section>${cta(v)}`;
  }
  function contact(v){
    const c=v.company;
    return pageIntro(v,'contact','Contact us')+extra(v.d.pages.contact)+`<section class="contact-page-grid light" id="contact-details"><div class="contact-page-details"><div class="contact-row"><span class="eyebrow">Contact person</span><p>${h(c.contact)}</p></div>
      <div class="contact-row"><span class="eyebrow">Phone</span><div class="contact-phone-list">${phoneLinks(v)}</div></div><div class="contact-row"><span class="eyebrow">Email</span><a href="mailto:${h(c.email)}">${h(c.email)}</a></div><div class="contact-row"><span class="eyebrow">Office</span><address>${h(c.address)}</address></div>
      <div class="contact-actions">${button('Call our team','tel:'+v.tel)}<a class="pill secondary" href="https://wa.me/${h(c.whatsapp)}" target="_blank" rel="noopener noreferrer">WhatsApp ${arrow('diag')}</a></div></div>
      <div class="enquiry-panel"><h2 class="display">Project enquiry</h2><form id="enquiry-form" method="post" action="${v.u('contact.html')}"><div class="form-two-col">
      <div><label for="enquiry-name">Your name <span>*</span></label><input id="enquiry-name" name="name" autocomplete="name" required maxlength="100"></div>
      <div><label for="enquiry-phone">Phone number <span>*</span></label><input id="enquiry-phone" name="phone" autocomplete="tel" inputmode="tel" type="tel" required minlength="7" maxlength="25"></div></div>
      <label for="enquiry-email">Email address</label><input id="enquiry-email" name="email" type="email" autocomplete="email" maxlength="150">
      <label for="enquiry-service">Service required <span>*</span></label><select id="enquiry-service" name="service" required><option value="">Select a service</option>${v.services.map(s=>`<option>${h(s.name)}</option>`).join('')}<option>Other civil works</option></select>
      <label for="enquiry-message">Project details <span>*</span></label><textarea id="enquiry-message" name="message" rows="4" required minlength="10" maxlength="2000" placeholder="Location, scope of work and your requirement"></textarea>
      <div class="form-actions"><button class="pill" type="submit">Continue on WhatsApp ${arrow('diag')}</button><button class="small-link" type="button" id="email-enquiry">Send by email ${arrow('diag')}</button></div>
      <p class="form-channel-note">Review and send your enquiry in WhatsApp or your email app.</p><p id="enquiry-status" class="form-status" role="status"></p></form></div></section>
      ${v.d.sections.officeMap?`<section class="section light" id="office">${sectionHead('Visit our office.')}${mapPanel(v,['office'],c.address,true)}</section>`:''}`;
  }
  function gallery(v){
    const rows=visible(v.d.gallery);
    return pageIntro(v,'gallery','Gallery')+extra(v.d.pages.gallery)+`<section class="section light"><div class="visitor-gallery">${rows.map(x=>`<figure><a href="${h(mediaUrl(x.media,v.preview))}" target="_blank" rel="noopener noreferrer">${photo(x.media,x.alt,v)}</a><figcaption><strong>${h(x.title)}</strong><p>${h(x.description)}</p></figcaption></figure>`).join('')}</div>${rows.length?'':'<p>No photos have been published yet.</p>'}</section>${cta(v)}`;
  }
  function updates(v){
    const rows=visible(v.d.updates).sort((a,b)=>b.date.localeCompare(a.date)||a.order-b.order);
    return pageIntro(v,'updates','Company news')+extra(v.d.pages.updates)+`<section class="section light"><div class="visitor-updates">${rows.map(x=>`<article class="download-panel"><div><time class="eyebrow" datetime="${h(x.date)}">${h(x.date)}</time><h2 class="display">${h(x.title)}</h2>${paragraphs(x.body)}</div>${photo(x.photo,x.alt||x.title,v,'update-photo')}</article>`).join('')}</div>${rows.length?'':'<p>No updates have been published yet.</p>'}</section>${cta(v)}`;
  }
  function render(d,filename,{preview=false,origin}){
    const v=context(d,preview,origin);
    const key=pageKeys.find(k=>paths[k]===filename);
    if(key&&show(v,key)){
      const p=displayPage(v,key);
      const renderers={home,about,services:x=>pageIntro(x,'services','Our expertise')+extra(p)+`<section class="section light capability-section"><div class="capability-grid">${x.services.map((s,i)=>serviceCard(x,s,i,'h2')).join('')}</div></section>`+cta(x),projects:projectsPage,clients:clientsPage,resources,contact,gallery,updates};
      const maps=key==='projects'||(key==='contact'&&d.sections.officeMap);
      return {status:200,maps,html:layout(v,{page:key,filename,title:p.metaTitle||p.title.replace(/\n/g,' '),desc:p.metaDescription||p.lead,body:renderers[key](v),maps})};
    }
    const project=show(v,'projects')&&v.projects.find(p=>titleId(p)===filename);
    if(project)return {status:200,maps:true,html:layout(v,{page:'projects',filename,title:project.metaTitle||project.title,desc:project.metaDescription||project.scope.slice(0,270),body:projectDetail(v,project),maps:true})};
    const service=show(v,'services')&&v.services.find(s=>serviceId(s)===filename);
    if(service)return {status:200,html:layout(v,{page:'services',filename,title:service.metaTitle||service.name,desc:service.metaDescription||service.intro,body:serviceDetail(v,service)})};
    return {status:404,html:layout(v,{page:'none',title:'Page not found',notFound:true,body:intro(v,'none','Page not found','This page isn’t available.','Return to the homepage to continue.')+`<section class="section light">${button('Return home',v.u())}</section>`})};
  }
  const sitemap = (d,origin)=>[...pageKeys.filter(k=>d.pages[k].visible).map(k=>paths[k]),...(d.pages.projects.visible?visible(d.projects).map(titleId):[]),...(d.pages.services.visible?visible(d.services).map(serviceId):[])].map(f=>'<url><loc>'+h(origin+'/'+f)+'</loc></url>').join('');
  return { h, render, projectData, sitemap, mediaUrl };
})();
