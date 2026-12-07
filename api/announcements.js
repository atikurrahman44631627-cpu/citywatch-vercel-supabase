const { getSupabase } = require('../lib/supabase');
const { getSessionUser } = require('../lib/auth');
const { sendJson, readJsonBody, getQuery } = require('../lib/http');

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabase();
    const session = getSessionUser(req);
    const query = getQuery(req);

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('announcements')
        .select('id, title, message, created_by, created_at, users(name)')
        .order('created_at', { ascending: false });

      if (error) return sendJson(res, 500, { success: false, message: error.message });

      const announcements = (data || []).map((a) => ({
        id: a.id,
        title: a.title,
        message: a.message,
        created_by: a.created_by,
        author_name: a.users?.name || 'Authority',
        created_at: a.created_at
      }));

      return sendJson(res, 200, { success: true, announcements });
    }

    if (!session || !['admin', 'authority'].includes(session.role)) {
      return sendJson(res, 403, { success: false, message: 'Admin or Authority access required' });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const message = String(body.message || body.description || '').trim();

      if (!title || !message) {
        return sendJson(res, 400, { success: false, message: 'Title and message are required.' });
      }
      if (title.length > 200) {
        return sendJson(res, 400, { success: false, message: 'Title must be less than 200 characters.' });
      }

      const { data, error } = await supabase
        .from('announcements')
        .insert({ title, message, created_by: session.id })
        .select('*')
        .single();

      if (error) return sendJson(res, 500, { success: false, message: error.message });
      return sendJson(res, 201, { success: true, message: 'Announcement created successfully!', announcement: data });
    }

    if (req.method === 'PUT') {
      if (session.role !== 'admin') {
        return sendJson(res, 403, { success: false, message: 'Admin access required' });
      }
      const body = await readJsonBody(req);
      const id = Number(body.id);
      const title = String(body.title || '').trim();
      const message = String(body.message || body.description || '').trim();

      if (!id || !title || !message) {
        return sendJson(res, 400, { success: false, message: 'ID, title, and message are required.' });
      }

      const { data, error } = await supabase
        .from('announcements')
        .update({ title, message })
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) return sendJson(res, 500, { success: false, message: error.message });
      if (!data) return sendJson(res, 404, { success: false, message: 'Announcement not found' });

      return sendJson(res, 200, { success: true, message: 'Announcement updated successfully!', announcement: data });
    }

    if (req.method === 'DELETE') {
      if (session.role !== 'admin') {
        return sendJson(res, 403, { success: false, message: 'Admin access required' });
      }
      const body = await readJsonBody(req);
      const id = Number(query.id || body.id);
      if (!id) return sendJson(res, 400, { success: false, message: 'Announcement ID is required' });

      const { error } = await supabase.from('announcements').delete().eq('id', id);
      if (error) return sendJson(res, 500, { success: false, message: error.message });

      return sendJson(res, 200, { success: true, message: 'Announcement deleted successfully!' });
    }

    return sendJson(res, 405, { success: false, message: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
};
