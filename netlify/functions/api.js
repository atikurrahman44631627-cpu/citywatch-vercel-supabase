const handlers = {
  auth: require('../../api/auth'),
  issues: require('../../api/issues'),
  votes: require('../../api/votes'),
  announcements: require('../../api/announcements'),
  users: require('../../api/users'),
  health: require('../../api/health')
};

function extractEndpoint(rawPath) {
  const cleaned = String(rawPath || '')
    .replace(/^\/\.netlify\/functions\/api\/?/, '')
    .replace(/^\/api\/?/, '')
    .replace(/\.js$/, '');
  return cleaned.split('/')[0];
}

function buildQueryString(event) {
  if (event.rawQuery) return event.rawQuery;
  const params = event.queryStringParameters || {};
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) sp.append(k, String(v));
  }
  return sp.toString();
}

exports.handler = async function (event) {
  const endpoint = extractEndpoint(event.path);
  const targetHandler = handlers[endpoint];

  if (!targetHandler) {
    return {
      statusCode: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ success: false, message: 'API route not found' })
    };
  }

  const qs = buildQueryString(event);
  let parsedBody = {};
  if (event.body) {
    const rawBody = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ success: false, message: 'Invalid JSON request body' })
      };
    }
  }

  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(event.headers || {})) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const mockReq = {
    method: (event.httpMethod || 'GET').toUpperCase(),
    url: `/api/${endpoint}${qs ? `?${qs}` : ''}`,
    headers: normalizedHeaders,
    body: parsedBody
  };

  return new Promise((resolve) => {
    const outHeaders = {};
    const setCookieValues = [];

    const mockRes = {
      statusCode: 200,
      setHeader(name, value) {
        if (name.toLowerCase() === 'set-cookie') {
          if (Array.isArray(value)) {
            setCookieValues.push(...value);
          } else {
            setCookieValues.push(String(value));
          }
        } else {
          outHeaders[name] = value;
        }
      },
      end(chunk) {
        const response = {
          statusCode: mockRes.statusCode || 200,
          headers: outHeaders,
          body: chunk ? String(chunk) : ''
        };
        if (setCookieValues.length > 0) {
          response.multiValueHeaders = { 'Set-Cookie': setCookieValues };
        }
        resolve(response);
      }
    };

    Promise.resolve(targetHandler(mockReq, mockRes)).catch((err) => {
      resolve({
        statusCode: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ success: false, message: err.message || 'Internal Server Error' })
      });
    });
  });
};
