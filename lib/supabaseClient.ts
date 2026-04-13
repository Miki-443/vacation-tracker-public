import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/types/supabase';

let cachedClient: SupabaseClient<Database> | null = null;

type BrowserEnvWindow = typeof window & {
  __env?: Record<string, string | undefined>;
  env?: Record<string, string | undefined>;
};

const getEnvValue = (key: string): string | undefined => {
  if (typeof process !== 'undefined' && process.env?.[key]) {
    return process.env[key];
  }

  if (typeof window !== 'undefined') {
    const globalWindow = window as BrowserEnvWindow;

    const value = globalWindow.__env?.[key] ?? globalWindow.env?.[key];
    if (value) {
      return value;
    }
  }

  return undefined;
};

const resolveSupabaseCredentials = () => {
  const url =
    getEnvValue('NEXT_PUBLIC_SUPABASE_URL') ??
    getEnvValue('VITE_SUPABASE_URL') ??
    getEnvValue('SUPABASE_URL');

  const anonKey =
    getEnvValue('NEXT_PUBLIC_SUPABASE_ANON_KEY') ??
    getEnvValue('VITE_SUPABASE_ANON_KEY') ??
    getEnvValue('SUPABASE_ANON_KEY');

  if (!url || !anonKey) {
    throw new Error('Supabase credentials are not configured.');
  }

  return { url, anonKey };
};

export const getSupabaseClient = (): SupabaseClient<Database> => {
  if (!cachedClient) {
    const { url, anonKey } = resolveSupabaseCredentials();

    cachedClient = createClient<Database>(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
  }

  return cachedClient;
};
