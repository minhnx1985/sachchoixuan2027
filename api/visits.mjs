import {createHash} from 'node:crypto';

const productionOrigins = ['https://sachchoixuan2027.vercel.app', 'https://sachchoixuan2027.nhanam.vn'];
const countKey = 'nha-tap-2027:visits:v1:count';
const sessionPrefix = 'nha-tap-2027:visits:v1:session:';
const ttlSeconds = 86400;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// Atomic Redis operation: simultaneous visits cannot lose increments or count a session twice.
const incrementOnce = `local fresh = redis.call('SET', KEYS[2], '1', 'NX', 'EX', ARGV[1])
if fresh then return redis.call('INCR', KEYS[1]) end
return tonumber(redis.call('GET', KEYS[1]) or '0')`;

export function createVisitHandler({env = process.env, fetchImpl = fetch, allowedOrigins = productionOrigins} = {}) {
  const allowed = new Set(allowedOrigins);
  return async function visits(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fail = (status, error) => res.status(status).json({error});
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return fail(405, 'method_not_allowed');
    }
    const origin = req.headers.origin;
    if (!allowed.has(origin) || new URL(origin).host !== req.headers.host ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return fail(403, 'origin_not_allowed');
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return fail(415, 'json_required');
    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > 256) return fail(413, 'body_too_large');
    let body = req.body;
    if (typeof body === 'string') {
      if (body.length > 256) return fail(413, 'body_too_large');
      try { body = JSON.parse(body); } catch { return fail(400, 'invalid_json'); }
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 || typeof body.token !== 'string' || !uuid.test(body.token)) return fail(400, 'invalid_session');
    // Deployments are inert until an explicitly configured, persistent store is enabled.
    if (env.VISIT_COUNTER_ENABLED !== '1' || env.VERCEL_ENV && env.VERCEL_ENV !== 'production') return fail(503, 'counter_unavailable');
    const sessionHash = createHash('sha256').update(body.token).digest('hex');
    const storeUrl = env.VISIT_REDIS_REST_URL || env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
    const storeToken = env.VISIT_REDIS_REST_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
    const payload = ['EVAL', incrementOnce, 2, countKey, sessionPrefix + sessionHash, ttlSeconds];
    if (!storeUrl || !storeToken) return fail(503, 'counter_unavailable');
    let endpoint;
    try {
      endpoint = new URL(storeUrl);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error('invalid_store');
    } catch { return fail(503, 'counter_unavailable'); }
    // Only a hash of the random, temporary tab token reaches storage. No IP, user-agent, URL or cookie is stored.
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST', headers: {'Authorization': 'Bearer ' + storeToken, 'Content-Type': 'application/json'},
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3500),
        body: JSON.stringify(payload)
      });
      if (!response.ok) return fail(503, 'counter_unavailable');
      const data = await response.json();
      const count = data.result;
      if (data.error || !Number.isSafeInteger(count) || count < 1) return fail(503, 'counter_unavailable');
      return res.status(200).json({count});
    } catch { return fail(503, 'counter_unavailable'); }
  };
}

export default createVisitHandler();
