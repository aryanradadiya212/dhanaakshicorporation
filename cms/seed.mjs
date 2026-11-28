const page = (label, title, lead, extra = {}) => ({
  label, title, lead, body: '', secondary: '', metaTitle: '', metaDescription: '', visible: true, ...extra,
});
export function buildSeed(base) {
  const { company, services, projects, team, machinery, featured } = base;
  const office = base.locations.office;
  return {
    schema: 1,
    company: {
      name: company.name, tagline: company.tagline, identity: company.identity,
      phone: company.phone, phone2: '', whatsapp: company.whatsapp, email: company.email,
      contact: company.contact, address: company.address, experience: company.experience,
      regions: company.regions, mapProvider: 'google',
      officeLat: office.lat, officeLng: office.lng, officeLabel: office.label, officeQuery: office.query,
      heroMedia: 'site-photo', heroAlt: 'Reinforcement and formwork at a civil construction site',
      heroCaption: 'Reinforcement and formwork', brochure: 'company-profile',
      directorName: 'Rajani N. Radadiya', directorRole: 'Director',
      directorMessage: 'At Dhanaakshi Corporation, we are committed to quality construction, safety and integrity. We aim to earn lasting trust through dependable work and responsible project delivery.',
      seoTitle: 'Dhanaakshi Corporation', seoDescription: 'Government approved civil contractor in Gujarat. Substation civil works, bridges, RCC roads, buildings, cable trenches and railway infrastructure.',
    },
    pages: {
      home: page('Home', 'Civil infrastructure\nbuilt to last.', 'Substation civil works, bridges, roads and buildings for government and private clients across Gujarat.', {
        body: 'Dhanaakshi Corporation is a Surat-based civil contractor serving government departments, public utilities and private clients across Gujarat.',
        secondary: 'Our team handles foundations, reinforced concrete, structural and site development work. In-house plant and equipment support construction from excavation through handover.',
        metaTitle: 'Government Approved Civil Contractor',
      }),
      about: page('About Us', 'Dhanaakshi Corporation', 'Government approved civil contractor serving Gujarat.', {
        body: 'Dhanaakshi Corporation is a civil construction company serving government departments, public utilities and private clients across Gujarat.\n\nOur work spans substation civil infrastructure, minor bridges, RCC roads, public and industrial buildings, cable trenches, railway civil works and tower revetment.',
        secondary: 'With a skilled workforce and in-house resources, we seek cost-effective, durable solutions while maintaining quality, safety and efficiency throughout construction.',
      }),
      services: page('Services', 'Civil construction services', 'Explore our scope across substations, bridges, RCC roads, buildings, cable trenches and railway works.'),
      projects: page('Projects', 'Projects across Gujarat', 'Browse completed projects and ongoing works, or explore their locations on the map.'),
      clients: page('Clients', 'Clients & departments', 'We deliver civil works for public utilities, government departments and private organisations across Gujarat.'),
      resources: page('Resources', 'Company profile & equipment', 'Explore our company profile, project experience and in-house construction resources.'),
      contact: page('Contact', 'Discuss your civil works', 'Contact our Surat office for quotations, site visits and project enquiries.'),
      gallery: page('Gallery', 'Site gallery', 'A closer look at our civil construction work.', {visible:false}),
      updates: page('Updates', 'Company updates', 'News and announcements from Dhanaakshi Corporation.', {visible:false}),
    },
    sections: {
      metrics:true, company:true, director:true, services:true, featured:true, clients:true, map:true,
      team:true, missionVision:true, values:true, aboutDirector:true, machinery:true, documents:true, officeMap:true,
    },
    mission: 'To deliver durable, safe and cost-effective civil infrastructure that serves public and private needs, completed to specification, on schedule and within budget.',
    vision: 'To be a leading name in civil construction, recognised for engineering quality, integrity and a workforce that takes pride in building the nation’s infrastructure.',
    values: [
      ['Quality first','Consistent quality control from material selection to final handover.'],
      ['Integrity','Transparent dealings, honest documentation and statutory compliance.'],
      ['Safety','A safety-first approach protecting the workforce, the public and the project.'],
      ['Reliability','Planning, equipment and an experienced team supporting dependable execution.'],
    ].map(([name,description],i)=>({id:'value-'+(i+1),name,description,order:i+1,visible:true})),
    services: services.map((s,i)=>({
      id:s.id,name:s.name,short:s.short,intro:s.intro,text:s.text,scope:s.scope,
      art:s.id,order:i+1,visible:true,cover:'',alt:'',metaTitle:'',metaDescription:'',
    })),
    projects: projects.map((p,i)=>({
      id:p.id,title:p.title,location:p.location,city:'',district:'',state:'Gujarat',
      client:p.client,year:p.year,status:p.status,service:p.service,scope:p.scope,description:'',
      pinMode:'original',pinLat:null,pinLng:null,pinLabel:'',precision:'site',
      visible:true,order:i+1,featured:featured.includes(p.id),featureOrder:featured.indexOf(p.id)+1||i+20,
      cover:'',alt:'',photos:[],metaTitle:'',metaDescription:'',
    })),
    team: team.map((t,i)=>({...t,id:'team-'+(i+1),visible:true,order:i+1,photo:''})),
    machinery: machinery.map((m,i)=>({...m,id:'equipment-'+(i+1),visible:true,order:i+1})),
    clients: [
      ['GETCO','Power infrastructure'],['Indian Railways','Railway civil works'],
      ['R&B Department','Roads & bridges'],['DFCCIL','Infrastructure works'],
    ].map(([name,description],i)=>({id:'client-'+(i+1),name,description,order:i+1,visible:true,logo:''})),
    documents: [{id:'company-profile',title:'Company profile',description:'Company introduction, services, projects, team and plant & machinery.',file:'company-profile',order:1,visible:true}],
    gallery: [{id:'reinforcement-formwork',title:'Reinforcement and formwork',description:'Civil construction site photograph from our company profile.',media:'site-photo',alt:'Reinforcement and formwork at a civil construction site',order:1,visible:true}],
    updates: [],
  };
}
