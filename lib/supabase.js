const { createClient } = require('@supabase/supabase-js');

/**
 * Returns a configured Supabase server client using the Service Role key.
 */
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key || url.includes('your-project-id') || key.includes('PASTE_YOUR_SERVICE_ROLE_KEY_HERE')) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables. Configure them in .env or Vercel Project Settings.'
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false }
  });
}

module.exports = { getSupabase };
