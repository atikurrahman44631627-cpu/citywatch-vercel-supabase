const { getSupabase } = require('../lib/supabase');
const { sendJson } = require('../lib/http');

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabase();
    const { error } = await supabase.from('users').select('id').limit(1);
    if (error) {
      return sendJson(res, 500, {
        ok: false,
        configured: true,
        error: `Database query failed: ${error.message}`
      });
    }
    return sendJson(res, 200, { ok: true, configured: true, status: 'CityWatch Supabase Connected' });
  } catch (err) {
    return sendJson(res, 500, {
      ok: false,
      configured: false,
      error: err.message
    });
  }
};
