const { getSupabase } = require('../lib/supabase');
const { getSessionUser } = require('../lib/auth');
const { sendJson, readJsonBody, getQuery } = require('../lib/http');
const { uploadBase64Image } = require('../lib/upload');

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabase();
    const session = getSessionUser(req);
    if (!session) {
      return sendJson(res, 401, { success: false, message: 'Login required' });
    }

    const query = getQuery(req);

    if (req.method === 'GET') {
      const mode = query.mode || 'profile';

      if (mode === 'profile') {
        const { data: user, error } = await supabase
          .from('users')
          .select('id, name, email, mobile, nid, dob, role, profile_image, is_blocked, created_at')
          .eq('id', session.id)
          .single();

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, { success: true, user });
      }

      if (mode === 'stats') {
        if (!['admin', 'authority'].includes(session.role)) {
          return sendJson(res, 403, { success: false, message: 'Access denied' });
        }
        const [{ data: users }, { data: issues }, { count: announcementsCount }] = await Promise.all([
          supabase.from('users').select('role, is_blocked'),
          supabase.from('issues').select('status'),
          supabase.from('announcements').select('id', { count: 'exact', head: true })
        ]);

        const stats = {
          totalUsers: (users || []).length,
          citizens: (users || []).filter((u) => u.role === 'citizen').length,
          authorities: (users || []).filter((u) => u.role === 'authority').length,
          admins: (users || []).filter((u) => u.role === 'admin').length,
          blockedUsers: (users || []).filter((u) => u.is_blocked).length,
          totalIncidents: (issues || []).length,
          pendingIncidents: (issues || []).filter((i) => i.status === 'pending').length,
          reviewedIncidents: (issues || []).filter((i) => i.status === 'reviewed').length,
          resolvedIncidents: (issues || []).filter((i) => i.status === 'resolved').length,
          rejectedIncidents: (issues || []).filter((i) => i.status === 'rejected').length,
          activeAnnouncements: announcementsCount || 0
        };
        return sendJson(res, 200, { success: true, stats });
      }

      if (mode === 'list') {
        if (session.role !== 'admin') {
          return sendJson(res, 403, { success: false, message: 'Admin access required' });
        }
        let dbQuery = supabase
          .from('users')
          .select('id, name, email, mobile, nid, dob, role, is_blocked, created_at')
          .order('id', { ascending: true });

        if (query.role) {
          dbQuery = dbQuery.eq('role', query.role);
        }

        const { data: users, error } = await dbQuery;
        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, { success: true, users: users || [] });
      }

      return sendJson(res, 400, { success: false, message: 'Invalid mode' });
    }

    if (req.method === 'POST') {
      if (session.role !== 'admin') {
        return sendJson(res, 403, { success: false, message: 'Admin access required' });
      }
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const mobile = String(body.mobile || body.phone || '').trim();
      const nid = String(body.nid || '').trim();
      const password = String(body.password || '').trim();
      const role = String(body.role || 'citizen').trim();

      if (!name || !email || !password || !['citizen', 'authority', 'admin'].includes(role)) {
        return sendJson(res, 400, { success: false, message: 'Name, email, password, and valid role are required.' });
      }

      const { data, error } = await supabase
        .from('users')
        .insert({ name, email, mobile, nid, password, role })
        .select('id, name, email, mobile, nid, role, is_blocked')
        .single();

      if (error) return sendJson(res, 500, { success: false, message: error.message });
      return sendJson(res, 201, { success: true, message: `${role} added successfully!`, user: data });
    }

    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      const action = body.action;

      if (action === 'update_profile') {
        const name = String(body.name || '').trim();
        const dob = body.dob ? String(body.dob).trim() : null;
        const mobile = String(body.mobile || '').trim();

        if (!name) return sendJson(res, 400, { success: false, message: 'Name is required.' });
        if (mobile && !/^\d{11}$/.test(mobile)) {
          return sendJson(res, 400, { success: false, message: 'Mobile must be 11 digits.' });
        }

        const updates = { name, dob: dob || null, mobile };
        if (body.profile_image_base64) {
          updates.profile_image = await uploadBase64Image(supabase, body.profile_image_base64, 'profiles');
        }

        const { data, error } = await supabase
          .from('users')
          .update(updates)
          .eq('id', session.id)
          .select('id, name, email, mobile, nid, dob, role, profile_image')
          .single();

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, { success: true, message: 'Profile updated successfully!', user: data });
      }

      if (action === 'change_password') {
        const currentPassword = String(body.current_password || '');
        const newPassword = String(body.new_password || '');
        const confirmPassword = String(body.confirm_password || '');

        if (!currentPassword || !newPassword) {
          return sendJson(res, 400, { success: false, message: 'All password fields are required.' });
        }
        if (newPassword !== confirmPassword) {
          return sendJson(res, 400, { success: false, message: 'New passwords do not match.' });
        }
        if (currentPassword === newPassword) {
          return sendJson(res, 400, { success: false, message: 'New password must be different from current password.' });
        }

        const { data: user } = await supabase
          .from('users')
          .select('id, password')
          .eq('id', session.id)
          .single();

        if (!user || user.password !== currentPassword) {
          return sendJson(res, 400, { success: false, message: 'Current password is incorrect.' });
        }

        const { error } = await supabase
          .from('users')
          .update({ password: newPassword })
          .eq('id', session.id);

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, { success: true, message: 'Password changed successfully!' });
      }

      if (session.role !== 'admin') {
        return sendJson(res, 403, { success: false, message: 'Admin access required' });
      }

      const targetId = Number(body.id);
      if (!targetId) return sendJson(res, 400, { success: false, message: 'User ID is required' });

      if (action === 'block' || action === 'unblock') {
        if (targetId === Number(session.id) && action === 'block') {
          return sendJson(res, 400, { success: false, message: 'You cannot block yourself.' });
        }
        const { error } = await supabase
          .from('users')
          .update({ is_blocked: action === 'block' })
          .eq('id', targetId);

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, {
          success: true,
          message: action === 'block' ? 'User blocked successfully!' : 'User unblocked successfully!'
        });
      }

      if (action === 'admin_edit') {
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const mobile = String(body.mobile || '').trim();
        const dob = body.dob ? String(body.dob).trim() : null;
        const nid = String(body.nid || '').trim();
        const role = String(body.role || 'citizen').trim();

        if (!name || !email) {
          return sendJson(res, 400, { success: false, message: 'Name and email are required.' });
        }

        const { error } = await supabase
          .from('users')
          .update({ name, email, mobile, dob: dob || null, nid, role })
          .eq('id', targetId);

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        return sendJson(res, 200, { success: true, message: 'User updated successfully!' });
      }

      return sendJson(res, 400, { success: false, message: 'Invalid action' });
    }

    if (req.method === 'DELETE') {
      if (session.role !== 'admin') {
        return sendJson(res, 403, { success: false, message: 'Admin access required' });
      }
      const body = await readJsonBody(req);
      const id = Number(query.id || body.id);
      if (!id) return sendJson(res, 400, { success: false, message: 'User ID is required' });
      if (id === Number(session.id)) {
        return sendJson(res, 400, { success: false, message: 'You cannot delete your own account.' });
      }

      const { error } = await supabase.from('users').delete().eq('id', id);
      if (error) return sendJson(res, 500, { success: false, message: error.message });

      return sendJson(res, 200, { success: true, message: 'User deleted successfully!' });
    }

    return sendJson(res, 405, { success: false, message: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
};
