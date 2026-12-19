import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://yonnpxrijajcittwlwtf.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_xkgCj7DRfVSJ0dbsJ-2lEg_lt1Tb2gV';

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;

export const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'shajareh_negar_auth_v1',
  },
});

export function getAuthRedirectUrl(): string {
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
    // Avoid redirecting to localhost when running inside Capacitor Android WebView
    if (!/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
      return window.location.origin + window.location.pathname;
    }
  }
  return 'https://hidooch980.github.io/shajareh-negar/';
}
