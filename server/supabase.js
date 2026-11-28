import { createClient } from '@supabase/supabase-js';

const options = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const storageMissing = error => [404, '404', 'NoSuchKey', 'not_found'].includes(error?.statusCode ?? error?.status ?? error?.code);

export function supabaseServices(config) {
  const service = createClient(config.supabaseUrl, config.serverKey, options);
  let checkUntil = 0;
  let checkPromise;
  async function storage() {
    if (checkUntil < Date.now()) {
      if (!checkPromise) checkPromise = (async () => {
        const { data, error } = await service.storage.getBucket(config.bucket);
        if (error || !data || data.public) throw new Error('The private media bucket is missing or not private.');
        checkUntil = Date.now() + 300000;
      })().finally(() => { checkPromise = undefined; });
      await checkPromise;
    }
    return service.storage.from(config.bucket);
  }
  return {
    async verifyPassword(email, password) {
      const client = createClient(config.supabaseUrl, config.publishableKey, options);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.status >= 500) throw new Error('Sign-in provider unavailable.');
        return null;
      }
      const user = data?.user;
      if (!user?.id || !user.email_confirmed_at || user.email?.toLowerCase() !== email) return null;
      return { id: user.id, email };
    },
    bucket: {
      async verify() { await storage(); },
      async signUpload(path) {
        const { data, error } = await (await storage()).createSignedUploadUrl(path, { upsert: false });
        if (error) throw new Error('Could not authorize upload.');
        const url = new URL(data.signedUrl);
        if (url.origin !== config.supabaseUrl || !url.pathname.startsWith('/storage/v1/object/upload/sign/')) throw new Error('Unexpected upload URL.');
        return url.href;
      },
      async download(path) {
        const { data, error } = await (await storage()).download(path);
        if (!error) return data;
        if (storageMissing(error)) return null;
        throw new Error('Media download failed.');
      },
      async head(path) {
        const { data, error } = await (await storage()).info(path);
        if (!error) return data;
        if (storageMissing(error)) return null;
        throw new Error('Media lookup failed.');
      },
      async put(path, file, type) {
        const { error } = await (await storage()).upload(path, file, { contentType: type, cacheControl: '60', upsert: false });
        if (error) {
          if ([409, '409', 'Duplicate', 'ResourceAlreadyExists'].includes(error.statusCode ?? error.status ?? error.code)) {
            const conflict = new Error('Media ID already exists.');
            conflict.conflict = true;
            throw conflict;
          }
          throw new Error('Media storage could not save the file.');
        }
      },
      async remove(paths) {
        if (!paths.length) return;
        const { error } = await (await storage()).remove(paths);
        if (error) throw new Error('Media cleanup failed.');
      },
    },
  };
}
