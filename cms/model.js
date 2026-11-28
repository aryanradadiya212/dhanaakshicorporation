import { SEED, ORIGINAL_PROJECT_PINS } from './content.js';

export const Model = (() => {
  const pageKeys = ['home','about','services','projects','clients','resources','contact','gallery','updates'];
  const artKeys = ['substations','bridges','roads','buildings','trenches','railway'];
  const groups = ['Leadership','Engineering','Site Supervision'];
  const builtins = {
    'site-photo': {id:'site-photo',name:'Civil site photograph.png',type:'image/png',asset:'/assets/site-photo.png'},
    'company-profile': {id:'company-profile',name:'Dhanaakshi Company Profile.pdf',type:'application/pdf',asset:'/assets/Dhanaakshi_Company_Profile.pdf'},
  };
  const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const uploadPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  class Problem extends Error {
    constructor(message,status=422,code='INVALID_DATA'){super(message);this.status=status;this.code=code;}
  }
  const problem = (path,msg) => { throw new Problem(path+': '+msg); };
  const obj = (value,path) => {
    if (!value || typeof value!=='object'||Array.isArray(value)) problem(path,'expected an object.');
    return value;
  };
  function str(value,path,max=160,required=false) {
    if(value===undefined||value===null)value='';
    if(typeof value!=='string')problem(path,'expected text.');
    const s=value.trim().normalize('NFC');
    if((required&&!s)||s.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s))problem(path,required?'enter valid text (up to '+max+' characters).':'use up to '+max+' characters.');
    return s;
  }
  function bool(value,path,def=true){if(value===undefined)return def;if(typeof value!=='boolean')problem(path,'expected on or off.');return value;}
  function num(value,path,min,max,nullable=false){
    if(nullable && (value===null||value===undefined||value===''))return null;
    if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)problem(path,'enter a number between '+min+' and '+max+'.');
    return value;
  }
  function integer(value,path,min,max){const n=num(value,path,min,max);if(!Number.isInteger(n))problem(path,'enter a whole number.');return n;}
  function one(value,path,options){if(!options.includes(value))problem(path,'select a listed option.');return value;}
  function list(value,path,max,read){if(!Array.isArray(value)||value.length>max)problem(path,'expected up to '+max+' items.');return value.map((x,i)=>read(x,path+' '+(i+1)));}
  function pair(lat,lng,path,needed=false){
    if((lat===null)!==(lng===null)||needed&&lat===null)problem(path,'enter both latitude and longitude.');
  }
  function cleanEmail(value,path){
    const v=str(value,path,180,true).toLowerCase();
    if(!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v))problem(path,'enter a valid email address.');
    return v;
  }
  const digits = value => value.replace(/[^0-9]/g,'');
  const footerDefaults = {
    description:'Serving government departments, public utilities and private clients across Gujarat.',
    quickLinksLabel:'Quick links',expertiseLabel:'Our expertise',contactLabel:'Contact our office',
    brochureLabel:'Company profile',copyrightText:'',tagline:'',
    quickLinks:true,expertise:true,contact:true,brochure:true,backToTop:true,
  };
  function mediaRef(value,path,media,kind,required=false){
    const id=str(value,path,64,required);
    if(!id)return '';
    const row=media.get(id);
    if(!row||!(kind==='image'?row.type.startsWith('image/'):row.type==='application/pdf'))problem(path,'select a '+(kind==='image'?'photo':'PDF')+' from this site’s Media Library.');
    return id;
  }
  // Supply new display fields on read without rewriting saved drafts or releases.
  function hydrateContent(d){
    return {...d,
      company:{...d.company,phone2:d.company.phone2??'',mapProvider:d.company.mapProvider??SEED.company.mapProvider},
      footer:{...footerDefaults,...d.footer},
      pages:Object.fromEntries(pageKeys.map(key=>[key,d.pages[key]??{...SEED.pages[key]}])),
      sections:Object.fromEntries(Object.entries(SEED.sections).map(([key,fallback])=>[key,d.sections[key]??fallback])),
    };
  }
  function cleanContent(input,uploaded=[]){
    const v=obj(input,'Content');
    if(v.schema!==1)problem('Content','this backup format is not supported.');
    const media=new Map(Object.values(builtins).concat(uploaded).map(m=>[m.id,m]));
    const out={schema:1};
    const c=obj(v.company,'Company');
    const company=out.company={};
    for(const [k,label,len,required] of [
      ['name','Company name',100,true],['tagline','Company tagline',180,true],['identity','Company designation',140,true],
      ['phone','Phone number 1',28,true],['phone2','Phone number 2',28,false],['whatsapp','WhatsApp number',22,true],['contact','Contact person',120,true],
      ['address','Office address',430,true],['officeLabel','Office pin label',160,true],['officeQuery','Google Maps search',240,true],
      ['heroAlt','Banner photo alt text',220,false],['heroCaption','Banner photo caption',170,false],
      ['directorName','Director’s name',110,true],['directorRole','Director’s designation',110,true],['directorMessage','Director’s message',1800,true],
      ['seoTitle','Default site title',90,true],['seoDescription','Default description',270,true],
    ])company[k]=str(c[k],label,len,required);
    for(const [key,label] of [['phone','Phone number 1'],['phone2','Phone number 2']]){
      if(company[key]&&(!/^\+?[0-9 ()-]+$/.test(company[key])||!/^\d{7,16}$/.test(digits(company[key]))))problem(label,'enter one valid telephone number. Use the other phone field for a second number.');
    }
    if(!/^[+0-9 ()-]+$/.test(company.whatsapp)||!/^\d{8,16}$/.test(digits(company.whatsapp)))problem('WhatsApp','include the international country code.');
    company.whatsapp=digits(company.whatsapp);
    company.email=cleanEmail(c.email,'Company email');
    company.experience=integer(c.experience,'Years of experience',0,200);
    company.officeLat=num(c.officeLat,'Office latitude',-85,85,true);
    company.officeLng=num(c.officeLng,'Office longitude',-180,180,true);
    pair(company.officeLat,company.officeLng,'Office map');
    company.regions=list(c.regions,'Service locations',32,(x,p)=>str(x,p,70,true));
    company.heroMedia=mediaRef(c.heroMedia,'Homepage banner',media,'image');
    company.brochure=mediaRef(c.brochure,'Company brochure',media,'pdf');
    company.mapProvider=one(c.mapProvider===undefined?SEED.company.mapProvider:c.mapProvider,'Map provider',['openstreetmap','google']);
    if(company.heroMedia&&!company.heroAlt)problem('Banner photo','add alt text.');
    const footer=v.footer===undefined?{}:obj(v.footer,'Footer');
    out.footer={};
    for(const [key,label,max] of [
      ['description','Footer description',900],['quickLinksLabel','Quick links heading',80],
      ['expertiseLabel','Services heading',80],['contactLabel','Contact heading',80],
      ['brochureLabel','Company profile link label',80],['copyrightText','Copyright text',240],['tagline','Footer tagline',180],
    ])out.footer[key]=str(footer[key]===undefined?footerDefaults[key]:footer[key],label,max,key.endsWith('Label'));
    for(const key of ['quickLinks','expertise','contact','brochure','backToTop'])out.footer[key]=bool(footer[key],key+' in footer',true);
    const pages=obj(v.pages,'Pages');
    out.pages={};
    for(const key of pageKeys){
      const p=key==='clients'&&!Object.hasOwn(pages,key)?SEED.pages.clients:obj(pages[key],key+' page');
      out.pages[key]={
        label:str(p.label,key+' menu label',30,true),title:str(p.title,key+' page title',200,true),
        lead:str(p.lead,key+' lead',560),body:str(p.body,key+' body',6000),secondary:str(p.secondary,key+' secondary text',4500),
        metaTitle:str(p.metaTitle,key+' SEO title',90),metaDescription:str(p.metaDescription,key+' SEO description',270),
        visible:key==='home'||bool(p.visible,key+' page visibility'),
      };
    }
    const sec=obj(v.sections,'Website sections');out.sections={};
    for(const [k,fallback] of Object.entries(SEED.sections))out.sections[k]=bool(sec[k],k+' visibility',fallback);
    out.mission=str(v.mission,'Mission',1800);out.vision=str(v.vision,'Vision',1800);
    function records(key,max,read){
      const ids=new Set();
      out[key]=list(v[key],key,max,(raw,p)=>{
        const x=obj(raw,p),id=str(x.id,p+' slug',80,true);
        if(!idPattern.test(id)||ids.has(id))problem(p,'use a unique slug with letters, digits and hyphens.');
        ids.add(id);
        return {id,...read(x,p,id),order:integer(x.order,p+' display order',0,9999),visible:bool(x.visible,p+' visibility')};
      });
    }
    const T=(x,k,p,max=140,required=false)=>str(x[k],p+' '+k,max,required);
    const m=(x,k,p,kind='image',required=false)=>mediaRef(x[k],p+' '+k,media,kind,required);
    const seo=(x,p)=>({metaTitle:T(x,'metaTitle',p,90),metaDescription:T(x,'metaDescription',p,270)});
    records('values',25,(x,p)=>({name:T(x,'name',p,100,true),description:T(x,'description',p,800,true)}));
    records('services',80,(x,p)=>({
      name:T(x,'name',p,110,true),short:T(x,'short',p,45,true),intro:T(x,'intro',p,560,true),text:T(x,'text',p,5000,true),
      scope:list(x.scope,p+' scope',32,(l,k)=>str(l,k,320,true)),art:one(x.art,p+' illustration',artKeys),
      cover:m(x,'cover',p),alt:T(x,'alt',p,220),...seo(x,p),
    }));
    if(!out.services.some(x=>x.visible))problem('Services','keep at least one visible service.');
    const byService=new Map(out.services.map(x=>[x.id,x]));
    records('projects',300,(x,p,id)=>{
      const service=str(x.service,p+' service',80,true);
      const selected=byService.get(service);
      if(!selected)problem(p,'choose an existing service.');
      if(x.visible!==false&&!selected.visible)problem(p,'show the project’s service or hide the project before saving.');
      const pinMode=one(x.pinMode,p+' map option',['original','custom','none']);
      if(pinMode==='original'&&!Object.hasOwn(ORIGINAL_PROJECT_PINS,id))problem(p,'select a custom pin or no pin for this project.');
      const pinLat=num(x.pinLat,p+' latitude',-85,85,true),pinLng=num(x.pinLng,p+' longitude',-180,180,true);
      pair(pinLat,pinLng,p+' location',pinMode==='custom');
      const year=T(x,'year',p,4,true);if(!/^(19|20|21)\d\d$/.test(year))problem(p+' year','enter a four-digit year.');
      return {
        title:T(x,'title',p,170,true),client:T(x,'client',p,170,true),location:T(x,'location',p,280,true),
        city:T(x,'city',p,110),district:T(x,'district',p,110),state:T(x,'state',p,110),
        status:one(x.status,p+' status',['Ongoing','Completed']),service,year,
        scope:T(x,'scope',p,3800,true),description:T(x,'description',p,6500),
        pinMode,pinLat,pinLng,pinLabel:T(x,'pinLabel',p,180),precision:one(x.precision,p+' pin accuracy',['site','locality','region']),
        cover:m(x,'cover',p),alt:T(x,'alt',p,220),photos:list(x.photos,p+' gallery',20,(a,k)=>mediaRef(a,k,media,'image',true)),
        featured:bool(x.featured,p+' featured',false),featureOrder:integer(x.featureOrder,p+' featured order',0,9999),...seo(x,p),
      };
    });
    records('team',100,(x,p)=>({name:T(x,'name',p,110,true),role:T(x,'role',p,110,true),group:one(x.group,p+' group',groups),experience:T(x,'experience',p,90),initials:T(x,'initials',p,5,true),photo:m(x,'photo',p)}));
    records('machinery',150,(x,p)=>({name:T(x,'name',p,120,true),quantity:integer(x.quantity,p+' quantity',0,100000)}));
    records('clients',100,(x,p)=>({name:T(x,'name',p,120,true),description:T(x,'description',p,250),logo:m(x,'logo',p)}));
    records('documents',80,(x,p)=>({title:T(x,'title',p,140,true),description:T(x,'description',p,800),file:m(x,'file',p,'pdf',true)}));
    records('gallery',120,(x,p)=>({title:T(x,'title',p,140,true),description:T(x,'description',p,800),alt:T(x,'alt',p,220,true),media:m(x,'media',p,'image',true)}));
    records('updates',100,(x,p)=>{
      const date=T(x,'date',p,10,true);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)problem(p,'select a valid date.');
      return {title:T(x,'title',p,140,true),date,body:T(x,'body',p,5000,true),photo:m(x,'photo',p),alt:T(x,'alt',p,220)};
    });
    if(JSON.stringify(out).length>950000)problem('Content','reduce the total amount of text before saving.');
    return out;
  }
  const visible = rows => rows.filter(x=>x.visible).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  function referencedMedia(d,visibleOnly=true){
    const ids=new Set([d.company.heroMedia,d.company.brochure]);
    const enabled={projects:d.pages.projects.visible,services:d.pages.services.visible,team:d.pages.about.visible&&d.sections.team,
      clients:d.sections.clients||d.pages.clients.visible,documents:d.pages.resources.visible&&d.sections.documents,gallery:d.pages.gallery.visible,updates:d.pages.updates.visible};
    const from=key=>visibleOnly?(enabled[key]?visible(d[key]):[]):d[key];
    for(const x of from('projects')){ids.add(x.cover);for(const a of x.photos)ids.add(a);}
    for(const [key,field] of Object.entries({services:'cover',team:'photo',clients:'logo',documents:'file',gallery:'media',updates:'photo'}))
      for(const x of from(key))ids.add(x[field]);
    ids.delete('');return ids;
  }
  return { pageKeys, artKeys, groups, builtins, uploadPattern, Problem, hydrateContent, cleanContent, cleanEmail, visible, referencedMedia };
})();
