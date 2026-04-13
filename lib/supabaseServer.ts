// lib/supabaseServer.ts
import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/supabase";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!url || !serviceKey) {
  throw new Error("Supabase URL or SERVICE role key not set in env");
}

export const supabaseServer = createClient<Database>(url, serviceKey, {
  auth: { persistSession: false },
});
