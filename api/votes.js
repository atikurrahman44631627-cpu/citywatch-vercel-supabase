const { getSupabase } = require('../lib/supabase');
const { getSessionUser } = require('../lib/auth');
const { sendJson, readJsonBody } = require('../lib/http');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return sendJson(res, 405, { success: false, message: 'Method not allowed' });
    }

    const session = getSessionUser(req);
    if (!session) {
      return sendJson(res, 401, { success: false, message: 'Not logged in' });
    }

    const body = await readJsonBody(req);
    const issueId = Number(body.issue_id);
    const vote = String(body.vote || '').trim();

    if (!issueId || !['up', 'down'].includes(vote)) {
      return sendJson(res, 400, { success: false, message: 'Invalid input' });
    }

    const supabase = getSupabase();
    const { data: existing } = await supabase
      .from('votes')
      .select('id, vote')
      .eq('issue_id', issueId)
      .eq('user_id', session.id)
      .maybeSingle();

    let userVote = vote;
    let message = 'Vote recorded';

    if (existing) {
      if (existing.vote === vote) {
        await supabase.from('votes').delete().eq('id', existing.id);
        userVote = null;
        message = 'Vote removed';
      } else {
        await supabase.from('votes').update({ vote }).eq('id', existing.id);
        message = 'Vote updated';
      }
    } else {
      const { error } = await supabase.from('votes').insert({
        issue_id: issueId,
        user_id: session.id,
        vote
      });
      if (error) return sendJson(res, 500, { success: false, message: error.message });
    }

    const { data: allVotes } = await supabase
      .from('votes')
      .select('vote')
      .eq('issue_id', issueId);

    let upVotes = 0;
    let downVotes = 0;
    for (const v of allVotes || []) {
      if (v.vote === 'up') upVotes += 1;
      if (v.vote === 'down') downVotes += 1;
    }

    return sendJson(res, 200, {
      success: true,
      message,
      user_vote: userVote,
      up_votes: upVotes,
      down_votes: downVotes
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
};
