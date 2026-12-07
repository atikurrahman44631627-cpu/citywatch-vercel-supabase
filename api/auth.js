const { getSupabase } = require('../lib/supabase');
const { getSessionUser, setAuthCookie, clearAuthCookie } = require('../lib/auth');
const { sendJson, readJsonBody, getQuery } = require('../lib/http');
const { uploadBase64Image } = require('../lib/upload');

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const session = getSessionUser(req);
      if (!session) {
        return sendJson(res, 200, { authenticated: false, user: null });
      }
      const supabase = getSupabase();
      const { data: user, error } = await supabase
        .from('users')
        .select('id, name, email, role, mobile, nid, dob, profile_image, is_blocked')
        .eq('id', session.id)
        .maybeSingle();

      if (error || !user || user.is_blocked) {
        clearAuthCookie(res);
        return sendJson(res, 200, { authenticated: false, user: null });
      }

      return sendJson(res, 200, { authenticated: true, user });
    }

    if (req.method !== 'POST') {
      return sendJson(res, 405, { success: false, message: 'Method not allowed' });
    }

    const query = getQuery(req);
    const body = await readJsonBody(req);
    const action = query.action || body.action;

    if (action === 'logout') {
      clearAuthCookie(res);
      return sendJson(res, 200, { success: true, message: 'Logged out successfully' });
    }

    const supabase = getSupabase();

    if (action === 'signup') {
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '').trim();
      const mobile = String(body.mobile || '').trim();
      const nid = String(body.nid || '').trim();
      const dob = body.dob ? String(body.dob).trim() : null;

      if (!name || !email || !password) {
        return sendJson(res, 400, { success: false, message: 'Name, email, and password are required.' });
      }

      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existing) {
        return sendJson(res, 409, { success: false, message: 'Email already exists.' });
      }

      let profileImage = '';
      if (body.profile_image_base64) {
        profileImage = await uploadBase64Image(supabase, body.profile_image_base64, 'profiles');
      }

      const { data: created, error } = await supabase
        .from('users')
        .insert({
          name,
          email,
          password,
          mobile,
          nid,
          dob: dob || null,
          role: 'citizen',
          profile_image: profileImage || ''
        })
        .select('id, name, email, role')
        .single();

      if (error) {
        return sendJson(res, 500, { success: false, message: error.message });
      }

      return sendJson(res, 201, {
        success: true,
        message: 'Registration successful! Please login with your credentials.',
        user: created
      });
    }

    if (action === 'login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '').trim();
      const role = String(body.role || '').trim();
      const remember = Boolean(body.remember);

      if (!email || !password || !role) {
        return sendJson(res, 400, { success: false, message: 'Email, password, and role are required.' });
      }

      const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .maybeSingle();

      if (error) {
        return sendJson(res, 500, { success: false, message: error.message });
      }

      if (!user) {
        return sendJson(res, 401, { success: false, message: `User not found with email: ${email}` });
      }

      if (user.is_blocked) {
        clearAuthCookie(res);
        return sendJson(res, 403, {
          success: false,
          message: 'Your account is blocked. Please contact support.'
        });
      }

      if (user.password !== password || user.role !== role) {
        return sendJson(res, 401, { success: false, message: 'Invalid password or role.' });
      }

      setAuthCookie(res, user, remember);

      const safeUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        profile_image: user.profile_image
      };

      return sendJson(res, 200, {
        success: true,
        message: 'Login successful',
        user: safeUser
      });
    }

    return sendJson(res, 400, { success: false, message: 'Invalid auth action.' });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
};
