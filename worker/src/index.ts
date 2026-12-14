interface Env {
  DB: D1Database;
  ADMIN_TOKEN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  NOTIFY_EMAIL?: string;
}

interface ContactPayload {
  name?: string;
  email?: string;
  topic?: string;
  message?: string;
  company?: string;
  sourceHost?: string;
}

const ALLOWED_ORIGINS = new Set([
  'https://www.nyasb.com',
  'https://nyasb.com',
  'https://support.cadence.nyasb.com',
  'https://not-your-average-soy-boys.github.io',
  'http://localhost:4321',
  'http://127.0.0.1:4321',
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://www.nyasb.com';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

function json(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin),
    },
  });
}

async function hashIp(ip: string): Promise<string> {
  const bytes = new TextEncoder().encode(ip);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sendResendEmail(
  env: Env,
  record: { id: string; name: string; email: string; topic: string; message: string; sourceHost: string }
): Promise<string> {
  if (!env.RESEND_API_KEY) return 'stored';
  const to = env.NOTIFY_EMAIL || 'nyasb.devs@gmail.com';
  const from = env.RESEND_FROM || 'NYASB Contact <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: record.email,
      subject: `[NYASB Contact] ${record.topic} — ${record.name}`,
      text: [
        `Submission ID: ${record.id}`,
        `From: ${record.name} <${record.email}>`,
        `Topic: ${record.topic}`,
        `Host: ${record.sourceHost}`,
        '',
        record.message,
      ].join('\n'),
    }),
  });

  return res.ok ? 'emailed' : `email_error_${res.status}`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'nyasb-contact' }, 200, origin);
    }

    if (url.pathname === '/api/submissions' && request.method === 'GET') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
        return json({ error: 'Unauthorized' }, 401, origin);
      }
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 50), 1), 200);
      const { results } = await env.DB.prepare(
        'SELECT id, created_at, name, email, topic, message, source_host, email_status FROM submissions ORDER BY created_at DESC LIMIT ?'
      )
        .bind(limit)
        .all();
      return json({ submissions: results }, 200, origin);
    }

    if (url.pathname === '/api/contact' && request.method === 'POST') {
      let body: ContactPayload;
      try {
        body = (await request.json()) as ContactPayload;
      } catch {
        return json({ error: 'Invalid JSON payload.' }, 400, origin);
      }

      // Silently accept honeypot bot submissions without persisting
      if (body.company && body.company.trim().length > 0) {
        return json({ ok: true }, 200, origin);
      }

      const name = (body.name || '').trim().slice(0, 140);
      const email = (body.email || '').trim().slice(0, 200);
      const topic = (body.topic || 'General / Say hi').trim().slice(0, 120);
      const message = (body.message || '').trim().slice(0, 6000);
      const sourceHost = (body.sourceHost || '').trim().slice(0, 120);

      if (!name || !email || !message) {
        return json({ error: 'Name, email, and message are required.' }, 400, origin);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Please provide a valid email address.' }, 400, origin);
      }

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const ipHash = await hashIp(ip);

      // Rate limit: max 5 messages per IP per hour
      const recent = await env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM submissions WHERE ip_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')"
      )
        .bind(ipHash)
        .first<{ cnt: number }>();

      if ((recent?.cnt ?? 0) >= 5) {
        return json({ error: 'Too many submissions. Please try again later.' }, 429, origin);
      }

      const id = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      let emailStatus = 'stored';
      try {
        emailStatus = await sendResendEmail(env, { id, name, email, topic, message, sourceHost });
      } catch {
        emailStatus = 'email_exception';
      }

      await env.DB.prepare(
        'INSERT INTO submissions (id, name, email, topic, message, source_host, ip_hash, email_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(id, name, email, topic, message, sourceHost || null, ipHash, emailStatus)
        .run();

      console.log(JSON.stringify({ event: 'contact_received', id, topic, sourceHost, emailStatus }));
      return json({ ok: true, id }, 200, origin);
    }

    return json({ error: 'Not found' }, 404, origin);
  },
};
