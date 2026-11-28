const trimmed = (...values) => values.find(value => typeof value === 'string' && value.trim())?.trim() ?? '';
export function readConfig(env = process.env) {
  const config = {
    databaseUrl: trimmed(env.POSTGRES_URL),
    supabaseUrl: trimmed(env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL),
    publishableKey: trimmed(env.SUPABASE_PUBLISHABLE_KEY, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, env.SUPABASE_ANON_KEY, env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serverKey: trimmed(env.SUPABASE_SECRET_KEY, env.SUPABASE_SERVICE_ROLE_KEY),
    ownerEmail: trimmed(env.CMS_OWNER_EMAIL).toLowerCase(),
    bucket: trimmed(env.SUPABASE_STORAGE_BUCKET) || 'dhanaakshi-hostinger-media',
    googleMapsKey: trimmed(env.GOOGLE_MAPS_API_KEY),
    siteUrl: trimmed(env.SITE_URL),
    vercel: env.VERCEL === '1',
  };
  const missing = [];
  if(config.siteUrl){
    try{
      const url=new URL(config.siteUrl);
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error();
      if(env.NODE_ENV==='production'&&url.protocol!=='https:')throw new Error();
      config.siteUrl=url.origin;
    }catch{missing.push('SITE_URL');}
  }else if(env.NODE_ENV==='production')missing.push('SITE_URL');
  try {
    const url = new URL(config.databaseUrl);
    // An optional raw password avoids manual URI encoding and leaves the existing host and user intact.
    if (typeof env.POSTGRES_PASSWORD === 'string' && env.POSTGRES_PASSWORD.length) {
      url.password = encodeURIComponent(env.POSTGRES_PASSWORD);
      config.databaseUrl = url.href;
    }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.password) throw new Error();
  } catch { missing.push('POSTGRES_URL'); }
  try {
    const url = new URL(config.supabaseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error();
    config.supabaseUrl = url.origin;
  } catch { missing.push('SUPABASE_URL'); }
  if (!config.publishableKey || config.publishableKey.startsWith('sb_secret_')) missing.push('SUPABASE_PUBLISHABLE_KEY');
  if (!config.serverKey || config.serverKey === config.publishableKey || config.serverKey.startsWith('sb_publishable_')) missing.push('SUPABASE_SECRET_KEY');
  if (config.ownerEmail.length > 180 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(config.ownerEmail)) missing.push('CMS_OWNER_EMAIL');
  if (!/^[a-z0-9][a-z0-9-]{2,61}$/.test(config.bucket)) missing.push('SUPABASE_STORAGE_BUCKET');
  return { ...config, missing, ready: missing.length === 0 };
}
