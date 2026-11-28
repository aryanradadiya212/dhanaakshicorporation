import { readFileSync } from 'node:fs';
import { Model } from './model.js';
import { Store } from './store.js';
import { Visitor } from './visitor.js';
import { prepareUpload, finishUpload } from '../server/media.js';

const ADMIN_HTML = readFileSync(new URL('./admin.html', import.meta.url), 'utf8');
const adminAssets = {
  '/admin/assets/admin.css': { type: 'text/css; charset=utf-8', body: readFileSync(new URL('./admin.css', import.meta.url)) },
  '/admin/assets/admin.js': { type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('./admin.js', import.meta.url)) },
};

const Http = (() => {
  const {Problem,uploadPattern,builtins}=Model;
  const headers=(type,extra={})=>({
    'content-type':type, 'cache-control':'private, no-store', 'x-content-type-options':'nosniff',
    'referrer-policy':'strict-origin-when-cross-origin', 'permissions-policy':'camera=(), microphone=(), geolocation=()',
    ...extra,
  });
  const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'";
  const cspGoogle=csp
    .replace("script-src 'self';","script-src 'self' https://maps.googleapis.com https://maps.gstatic.com;")
    .replace("style-src 'self' 'unsafe-inline';","style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;")
    .replace("img-src 'self' data: https://tile.openstreetmap.org;","img-src 'self' data: blob: https://tile.openstreetmap.org https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com;")
    .replace("font-src 'self';","font-src 'self' https://fonts.gstatic.com;")
    .replace("connect-src 'self';","connect-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com; worker-src 'self' blob:;");
  function googleKey(env){
    const key=typeof env.GOOGLE_MAPS_API_KEY==='string'?env.GOOGLE_MAPS_API_KEY.trim():'';
    return /^[a-zA-Z0-9_-]{20,120}$/.test(key)?key:'';
  }
  const keyFor=(content,env)=>content.company.mapProvider==='google'?googleKey(env):'';
  const adminInfo=(data,env)=>({...data,googleMapsConfigured:!!googleKey(env)});
  const response=(body,type,status=200,extra={})=>new Response(body,{status,headers:headers(type,extra)});
  const html=(s,status=200,withGoogle=false)=>response(s,'text/html; charset=utf-8',status,{'content-security-policy':withGoogle?cspGoogle:csp});
  const json=(value,status=200,extra={})=>response(JSON.stringify(value),'application/json; charset=utf-8',status,extra);
  const fileName=name=>"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()]/g,ch=>'%'+ch.charCodeAt(0).toString(16));
  function staticFile(name,head=false){
    const file=adminAssets[name];
    if(!file)return response('Not found.','text/plain; charset=utf-8',404);
    return response(head?null:file.body,file.type);
  }
  function adminPage(env,head){
    const policy=env.MEDIA_ORIGIN?csp.replace("connect-src 'self';","connect-src 'self' "+env.MEDIA_ORIGIN+";"):csp;
    return response(head?null:ADMIN_HTML,'text/html; charset=utf-8',200,{'content-security-policy':policy,'x-robots-tag':'noindex, nofollow'});
  }
  function forbidden(s,status=403){
    return html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin access · Dhanaakshi Corporation</title><link rel="stylesheet" href="/assets/base.css"></head><body><main class="section light"><p class="eyebrow">Dhanaakshi Corporation</p><h1 class="display section-display">Admin access</h1><p>${Visitor.h(s)}</p><p><a class="text-link" href="/">Return to website</a></p></main></body></html>`,status);
  }
  async function checkUser(req,env,api=false,head=false){
    if(!Store.identity(req,env)){
      if(api)throw new Problem('Sign in to continue.',401,'SIGN_IN');
      return response(null,'text/plain',302,{location:'/admin/login'});
    }
    if(!env.DB||!env.CMS_OWNER_EMAIL)throw new Problem('Admin storage or access is being set up.',503,'SETUP');
    const user=await Store.actor(req,env);
    if(user)return user;
    if(api)throw new Problem('This account does not have access to the Admin Panel.',403,'FORBIDDEN');
    return forbidden('This account does not have access to the Admin Panel.');
  }
  async function mediaResponse(env,id,head=false){
    if(!uploadPattern.test(id)||!env.DB||!env.BUCKET)return response('Not found.','text/plain; charset=utf-8',404);
    const m=await Store.mediaRecord(env.DB,id);
    if(!m)return response('Not found.','text/plain; charset=utf-8',404);
    const file=head?await env.BUCKET.head('cms/'+id):await env.BUCKET.download('cms/'+id);
    if(!file)return response('File unavailable.','text/plain; charset=utf-8',404);
    const out=head?{'content-length':String(m.size)}:{};
    if(m.mime_type==='application/pdf'){
      out['content-disposition']=fileName(m.name);
      out['content-security-policy']="sandbox; default-src 'none'";
    }
    return response(head?null:file.stream(),m.mime_type,200,out);
  }
  function sameOrigin(req,url){
    if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')throw new Problem('This action must come from the Admin Panel.',403,'ORIGIN');
  }
  async function api(req,env,url){
    const user=await checkUser(req,env,true);
    const db=env.DB,path=url.pathname,method=req.method;
    if(method!=='GET'&&method!=='HEAD')sameOrigin(req,url);
    if(path==='/api/admin/state'&&method==='GET')return json(adminInfo(await Store.state(db,user),env));
    if(path==='/api/admin/draft'&&method==='PUT'){
      const data=await Store.jsonBody(req);
      await Store.save(db,user,data);
      return json(adminInfo(await Store.state(db,user),env));
    }
    if(path==='/api/admin/publish'&&method==='POST')return json(adminInfo(await Store.publish(db,user,await Store.jsonBody(req,4096)),env));
    if(path==='/api/admin/history'&&method==='GET')return json(await Store.history(db));
    if(path==='/api/admin/restore'&&method==='POST')return json(adminInfo(await Store.restore(db,user,await Store.jsonBody(req,1100000)),env));
    if(path==='/api/admin/users'){
      if(method==='GET')return json(await Store.roles(db,env,user));
      if(method==='PUT')return json(await Store.roleChange(db,env,user,await Store.jsonBody(req,4096)));
    }
    if(path==='/api/admin/media/upload'){
      if(method==='POST')return json(await prepareUpload(env,user,await Store.jsonBody(req,4096)));
      if(method==='PUT')return json(await finishUpload(env,user,await Store.jsonBody(req,4096)),201);
    }
    if(path==='/api/admin/media'&&method==='PATCH')return json(await Store.archive(db,user,await Store.jsonBody(req,4096)));
    if(path==='/api/admin/backup'&&method==='GET'){
      Store.ownerOnly(user);
      const s=await Store.row(db);
      return json({format:'dhanaakshi-cms',version:1,createdAt:new Date().toISOString(),content:Store.decode(s.draft_json)},200,{'content-disposition':fileName('Dhanaakshi_Content_Backup_'+new Date().toISOString().slice(0,10)+'.json')});
    }
    return json({error:'This Admin action was not found.',code:'NOT_FOUND'},404);
  }
  function dataScript(content,preview,origin,env,head=false){
    const data=Visitor.projectData(content,preview,origin);
    const key=keyFor(content,env);
    data.map={...data.map,provider:key?'google':'openstreetmap',...(key?{googleKey:key}:{})};
    const script='window.DC_DATA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';\n';
    return response(head?null:script,'text/javascript; charset=utf-8');
  }
  async function preview(req,env,url,user,head){
    if(!url.pathname.startsWith('/admin/preview/'))return response(null,'text/plain',302,{location:'/admin/preview/'});
    const key=url.pathname.slice('/admin/preview/'.length);
    const state=await Store.row(env.DB);
    const d=Store.decode(state.draft_json);
    if(key==='assets/site-data.js')return dataScript(d,true,url.origin,env,head);
    const rendered=Visitor.render(d,key==='index.html'?'':key,{preview:true,origin:url.origin});
    if(rendered.status===200&&!head)await Store.review(env.DB,user,state.draft_revision);
    return html(head?null:rendered.html,rendered.status,rendered.maps&&!!keyFor(d,env));
  }
  async function handle(req,env){
    const url=new URL(req.url),path=url.pathname,head=req.method==='HEAD',get=req.method==='GET'||head;
    const isApi=path.startsWith('/api/admin/');
    try{
      if(isApi)return await api(req,env,url);
      if(path==='/admin'||path.startsWith('/admin/')){
        if(!get)return response('Method not allowed.','text/plain; charset=utf-8',405,{allow:'GET, HEAD'});
        const user=await checkUser(req,env,false,head);
        if(user instanceof Response)return user;
        if(path==='/admin'||path==='/admin/')return adminPage(env,head);
        if(path==='/admin/assets/admin.css'||path==='/admin/assets/admin.js')return staticFile(path,head);
        if(path==='/admin/preview'||path.startsWith('/admin/preview/'))return await preview(req,env,url,user,head);
        if(path.startsWith('/admin/media/'))return await mediaResponse(env,path.slice('/admin/media/'.length),head);
        return forbidden('This admin page was not found.',404);
      }
      if(!get)return response('Method not allowed.','text/plain; charset=utf-8',405,{allow:'GET, HEAD'});
      if(path==='/robots.txt')return response(head?null:'User-agent: *\nDisallow: /admin\nDisallow: /api/admin\nSitemap: '+url.origin+'/sitemap.xml\n','text/plain; charset=utf-8');
      if(path.startsWith('/assets/')&&path!=='/assets/site-data.js')return response('Not found.','text/plain; charset=utf-8',404);
      const d=await Store.published(env.DB);
      if(path==='/assets/site-data.js')return dataScript(d,false,url.origin,env,head);
      if(path==='/sitemap.xml')return response(head?null:'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Visitor.sitemap(d,url.origin)+'</urlset>','application/xml; charset=utf-8');
      if(path.startsWith('/media/')){
        const id=path.slice('/media/'.length);
        if(!Model.referencedMedia(d).has(id))return response('Not found.','text/plain; charset=utf-8',404);
        if(Object.hasOwn(builtins,id))return response(null,'text/plain; charset=utf-8',302,{location:builtins[id].asset});
        return await mediaResponse(env,id,head);
      }
      const filename=path==='/'||path==='/index.html'?'':path.slice(1);
      const result=Visitor.render(d,filename,{origin:url.origin});
      return html(head?null:result.html,result.status,result.maps&&!!keyFor(d,env));
    }catch(error){
      if(error instanceof Problem){
        const status=Number(error.status)||400;
        return isApi?json({error:error.message,code:error.code},status):forbidden(error.message,status);
      }
      console.error('Dhanaakshi CMS request failed',error?.name||'Error',path);
      return isApi?json({error:'The request could not be completed. Please try again.',code:'SERVER_ERROR'},503):
        forbidden('The website is temporarily unavailable. Please try again.',503);
    }
  }
  return {handle};
})();
export default {fetch:Http.handle};

