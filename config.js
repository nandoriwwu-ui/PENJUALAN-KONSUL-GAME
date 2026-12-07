
const SUPABASE_URL =
  "https://olcfzuqxbowikjpwuscy.supabase.co";

const SUPABASE_ANON_KEY =
  "sb_publishable_H9UOPIu4z7SNhaR9EeZCOA_h34ftO7b";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
