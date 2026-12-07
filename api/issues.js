const { getSupabase } = require('../lib/supabase');
const { getSessionUser } = require('../lib/auth');
const { sendJson, readJsonBody, getQuery } = require('../lib/http');
const { uploadBase64Image } = require('../lib/upload');

async function enrichIssuesWithVotes(supabase, issues, currentUserId) {
  if (!issues || issues.length === 0) return [];
  const issueIds = issues.map((i) => i.id);

  const { data: votes } = await supabase
    .from('votes')
    .select('issue_id, user_id, vote')
    .in('issue_id', issueIds);

  const voteStats = {};
  for (const id of issueIds) {
    voteStats[id] = { upvotes: 0, downvotes: 0, user_vote: null };
  }

  for (const v of votes || []) {
    if (!voteStats[v.issue_id]) continue;
    if (v.vote === 'up') voteStats[v.issue_id].upvotes += 1;
    if (v.vote === 'down') voteStats[v.issue_id].downvotes += 1;
    if (currentUserId && Number(v.user_id) === Number(currentUserId)) {
      voteStats[v.issue_id].user_vote = v.vote;
    }
  }

  return issues.map((issue) => ({
    id: issue.id,
    user_id: issue.user_id,
    author_name: issue.users?.name || 'Citizen',
    title: issue.title,
    description: issue.description,
    location: issue.location,
    image: issue.image || '',
    status: issue.status,
    created_at: issue.created_at,
    upvotes: voteStats[issue.id]?.upvotes || 0,
    downvotes: voteStats[issue.id]?.downvotes || 0,
    user_vote: voteStats[issue.id]?.user_vote || null
  }));
}

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabase();
    const session = getSessionUser(req);
    const query = getQuery(req);

    if (req.method === 'GET') {
      if (query.id) {
        const issueId = Number(query.id);
        const { data: issue, error } = await supabase
          .from('issues')
          .select('*, users(name)')
          .eq('id', issueId)
          .maybeSingle();

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        if (!issue) return sendJson(res, 404, { success: false, message: 'Issue not found' });

        const [enriched] = await enrichIssuesWithVotes(supabase, [issue], session?.id);
        return sendJson(res, 200, { success: true, issue: enriched });
      }

      const mode = query.mode || 'public';
      const search = String(query.search || '').trim().toLowerCase();
      const filter = String(query.filter || 'latest').trim();

      let dbQuery = supabase.from('issues').select('*, users(name)').order('id', { ascending: false });

      if (mode === 'mine') {
        if (!session) return sendJson(res, 401, { success: false, message: 'Login required' });
        dbQuery = dbQuery.eq('user_id', session.id);
      } else if (mode === 'manage') {
        if (!session || !['admin', 'authority'].includes(session.role)) {
          return sendJson(res, 403, { success: false, message: 'Admin or Authority access required' });
        }
        if (query.status) {
          dbQuery = dbQuery.eq('status', query.status);
        }
      } else {
        dbQuery = dbQuery.in('status', ['reviewed', 'resolved']);
      }

      const { data: rows, error } = await dbQuery;
      if (error) return sendJson(res, 500, { success: false, message: error.message });

      let enriched = await enrichIssuesWithVotes(supabase, rows || [], session?.id);

      if (search) {
        enriched = enriched.filter(
          (item) =>
            item.title.toLowerCase().includes(search) ||
            item.location.toLowerCase().includes(search) ||
            item.description.toLowerCase().includes(search)
        );
      }

      if (filter === 'upvotes') {
        enriched.sort((a, b) => b.upvotes - a.upvotes || b.id - a.id);
      } else if (filter === 'downvotes') {
        enriched.sort((a, b) => b.downvotes - a.downvotes || b.id - a.id);
      }

      if (query.limit) {
        enriched = enriched.slice(0, Number(query.limit));
      }

      return sendJson(res, 200, { success: true, issues: enriched });
    }

    if (!session) {
      return sendJson(res, 401, { success: false, message: 'Please login first' });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const location = String(body.location || '').trim();

      if (!title || !description || !location) {
        return sendJson(res, 400, { success: false, message: 'Title, description, and location are required.' });
      }

      let imageUrl = '';
      if (body.image_base64) {
        imageUrl = await uploadBase64Image(supabase, body.image_base64, 'issues');
      }

      const { data, error } = await supabase
        .from('issues')
        .insert({
          user_id: session.id,
          title,
          description,
          location,
          image: imageUrl || '',
          status: 'pending'
        })
        .select('*')
        .single();

      if (error) return sendJson(res, 500, { success: false, message: error.message });
      return sendJson(res, 201, { success: true, message: 'Issue submitted successfully!', issue: data });
    }

    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      const id = Number(body.id);
      if (!id) return sendJson(res, 400, { success: false, message: 'Issue ID is required' });

      if (['admin', 'authority'].includes(session.role)) {
        const updates = {};
        if (body.status) {
          const statusMap = {
            approved: 'reviewed',
            reviewed: 'reviewed',
            resolved: 'resolved',
            rejected: 'rejected',
            pending: 'pending'
          };
          const cleanStatus = statusMap[String(body.status).toLowerCase().trim()];
          if (!cleanStatus) {
            return sendJson(res, 400, { success: false, message: 'Invalid status' });
          }
          updates.status = cleanStatus;
        }
        if (session.role === 'admin') {
          if (body.title) updates.title = String(body.title).trim();
          if (body.description) updates.description = String(body.description).trim();
          if (body.location) updates.location = String(body.location).trim();
        }

        const { data, error } = await supabase
          .from('issues')
          .update(updates)
          .eq('id', id)
          .select('*')
          .maybeSingle();

        if (error) return sendJson(res, 500, { success: false, message: error.message });
        if (!data) return sendJson(res, 404, { success: false, message: 'Issue not found' });

        return sendJson(res, 200, { success: true, message: 'Issue updated successfully!', issue: data });
      }

      // Citizen editing own issue
      const title = String(body.title || '').trim();
      const description = String(body.description || '').trim();
      const location = String(body.location || '').trim();
      if (!title || !description || !location) {
        return sendJson(res, 400, { success: false, message: 'All fields are required' });
      }

      const updates = { title, description, location };
      if (body.image_base64) {
        updates.image = await uploadBase64Image(supabase, body.image_base64, 'issues');
      }

      const { data, error } = await supabase
        .from('issues')
        .update(updates)
        .eq('id', id)
        .eq('user_id', session.id)
        .select('*')
        .maybeSingle();

      if (error) return sendJson(res, 500, { success: false, message: error.message });
      if (!data) return sendJson(res, 404, { success: false, message: 'Issue not found or access denied' });

      return sendJson(res, 200, { success: true, message: 'Issue updated successfully!', issue: data });
    }

    if (req.method === 'DELETE') {
      const body = await readJsonBody(req);
      const id = Number(query.id || body.id);
      if (!id) return sendJson(res, 400, { success: false, message: 'Issue ID is required' });

      let delQuery = supabase.from('issues').delete().eq('id', id);
      if (session.role !== 'admin') {
        delQuery = delQuery.eq('user_id', session.id);
      }

      const { data, error } = await delQuery.select('id');
      if (error) return sendJson(res, 500, { success: false, message: error.message });
      if (!data || data.length === 0) {
        return sendJson(res, 404, { success: false, message: 'Issue not found or access denied' });
      }

      return sendJson(res, 200, { success: true, message: 'Issue deleted successfully!' });
    }

    return sendJson(res, 405, { success: false, message: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
};
