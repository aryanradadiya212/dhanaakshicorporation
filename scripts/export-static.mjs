import { mkdir, writeFile, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Model } from '../cms/model.js';
import { SEED } from '../cms/content.js';
import { Visitor } from '../cms/visitor.js';

const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const destination=path.resolve(process.argv[2]||path.join(root,'public_html'));
const sourceFolders=['cms','content','public','server','scripts','supabase','tests','.git','node_modules'];
if(destination===root||root.startsWith(destination+path.sep)||destination===path.parse(destination).root||
  sourceFolders.some(folder=>destination===path.join(root,folder)||destination.startsWith(path.join(root,folder)+path.sep)))
  throw new Error('Choose a separate export folder, such as public_html.');
const content=Model.cleanContent(SEED);
const configured=process.env.SITE_URL||'';
let origin='';
if(configured){const url=new URL(configured);if(url.protocol!=='https:'||url.pathname!=='/')throw new Error('SITE_URL must be an HTTPS origin.');origin=url.origin;}
await mkdir(destination,{recursive:true});
await cp(path.join(root,'public/assets'),path.join(destination,'assets'),{recursive:true});
const pages=['index.html','about.html','services.html','projects.html','clients.html','resources.html','contact.html',
  ...content.projects.filter(x=>x.visible).map(x=>'project-'+x.id+'.html'),
  ...content.services.filter(x=>x.visible).map(x=>'service-'+x.id+'.html'),
  ...['gallery','updates'].filter(x=>content.pages[x].visible).map(x=>x+'.html')];
for(const filename of pages){
  const rendered=Visitor.render(content,filename==='index.html'?'':filename,{origin});
  if(rendered.status!==200)throw new Error('Export failed for '+filename);
  const html=rendered.html
    .replaceAll('/media/site-photo','/assets/site-photo.png')
    .replaceAll('/media/company-profile','/assets/Dhanaakshi_Company_Profile.pdf');
  await writeFile(path.join(destination,filename),html);
}
const data=Visitor.projectData(content,false,origin);
data.map={...data.map,provider:'openstreetmap'};
await writeFile(path.join(destination,'assets/site-data.js'),'window.DC_DATA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';\n');
const notFound=Visitor.render(content,'page-not-found.html',{origin});
await writeFile(path.join(destination,'404.html'),notFound.html);
if(origin){
  await writeFile(path.join(destination,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Visitor.sitemap(content,origin)+'</urlset>');
}
await writeFile(path.join(destination,'robots.txt'),'User-agent: *\nAllow: /\n'+(origin?'Sitemap: '+origin+'/sitemap.xml\n':''));
await writeFile(path.join(destination,'.htaccess'),'Options -Indexes\nDirectoryIndex index.html\nErrorDocument 404 /404.html\n');
await writeFile(path.join(destination,'CONTENT-INFO.txt'),
  'Dhanaakshi Corporation — public website snapshot\n'+
  'Generated from the project source content, including '+content.projects.length+' projects and '+content.services.length+' services.\n'+
  'Upload the contents of this directory to your domain public_html.\n'+
  'The editable Admin requires the Node.js application at the repository root.\n'+
  'Saved changes and uploaded media in the existing hosted Admin are runtime data. Export its JSON backup and download its files to migrate those changes; see the main setup guide.\n');
console.log('Static export: '+pages.length+' complete pages, '+content.projects.length+' projects and '+content.services.length+' services.');
