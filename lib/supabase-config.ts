const PRODUCTION_URL = 'https://hzbsdzlhjmfgtexmhccv.supabase.co';
const PRODUCTION_KEY = 'sb_publishable_rfEbE2jbGBvG5GbE3wTm7w_FxzAfZVm';
export const AEROO_SESSION_COOKIE = 'aeroo_session';


const production=process.env.VERCEL_ENV==='production';
const requestedUrl=process.env.SIMPUL_SUPABASE_URL??'';
const requestedKey=process.env.SIMPUL_SUPABASE_PUBLISHABLE_KEY??'';
// Never let a branch, preview or test route talk to production (including via the baked-in URL).
const isolated = /^https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(requestedUrl)
  && new URL(requestedUrl).hostname!==new URL(PRODUCTION_URL).hostname
  && new URL(requestedUrl).hostname!=='hzbsdzlhjmfgtexmhccv.pooler.supabase.com'
  && Boolean(requestedKey) && requestedKey!==PRODUCTION_KEY;
export const AEROO_SUPABASE_URL = production ? PRODUCTION_URL : isolated ? requestedUrl : 'https://simpul-staging-unconfigured.invalid';
export const AEROO_SUPABASE_PUBLISHABLE_KEY = production ? PRODUCTION_KEY : isolated ? requestedKey : 'staging-not-configured';
