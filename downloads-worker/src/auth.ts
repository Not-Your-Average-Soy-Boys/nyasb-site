import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { AllowlistEntry, AllowlistRole, AppBindings, Env, SessionContext } from './types';
import { newId, normalizeEmail, randomDigits, randomHex, sha256Hex, timingSafeEqual } from './crypto';

const SESSION_COOKIE_HTTPS = '__Host-nyasb_dl_session';
const SESSION_COOKIE_DEV = 'nyasb_dl_session';
const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60;
const OTP_TTL_MS = 15 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

interface AllowlistRow {
  email: string;
  role: AllowlistRole;
  allowed_apps: string;
  display_name: string;
  note: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export function getPublicOrigin(reqUrl: string, env: Env): string {
  if (env.PUBLIC_ORIGIN?.trim()) {
    return env.PUBLIC_ORIGIN.trim().replace(/\/+$/, '');
  }
  const u = new URL(reqUrl);
  return u.origin;
}

export function isHttpsRequest(reqUrl: string, env: Env): boolean {
  return getPublicOrigin(reqUrl, env).startsWith('https://');
}

function cookieName(reqUrl: string, env: Env): string {
  return isHttpsRequest(reqUrl, env) ? SESSION_COOKIE_HTTPS : SESSION_COOKIE_DEV;
}

export function parseAllowlistRow(row: AllowlistRow): AllowlistEntry {
  let allowedApps: string[] = [];
  try {
    const parsed = JSON.parse(row.allowed_apps);
    if (Array.isArray(parsed)) {
      allowedApps = parsed.filter((v): v is string => typeof v === 'string');
    }
  } catch {
    allowedApps = [];
  }
  return {
    email: row.email,
    role: row.role,
    allowedApps,
    displayName: row.display_name,
    note: row.note,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function isAllowlistActive(entry: AllowlistEntry, now = new Date()): boolean {
  if (!entry.expiresAt) return true;
  const exp = Date.parse(entry.expiresAt);
  if (Number.isNaN(exp)) return true;
  return exp > now.getTime();
}

export function canAccessApp(user: AllowlistEntry, appSlug: string): boolean {
  if (user.role === 'admin') return true;
  return user.allowedApps.includes('*') || user.allowedApps.includes(appSlug);
}

export async function lookupActiveAllowlist(db: D1Database, rawEmail: string): Promise<AllowlistEntry | null> {
  const email = normalizeEmail(rawEmail);
  if (!email) return null;
  const row = await db
    .prepare(
      'SELECT email, role, allowed_apps, display_name, note, expires_at, created_at, updated_at FROM allowlist WHERE email = ? LIMIT 1'
    )
    .bind(email)
    .first<AllowlistRow>();
  if (!row) return null;
  const entry = parseAllowlistRow(row);
  return isAllowlistActive(entry) ? entry : null;
}

export async function createSession(
  c: Context<AppBindings>,
  email: string
): Promise<{ sessionId: string; rawToken: string }> {
  const normalized = normalizeEmail(email);
  const sessionId = newId('ses');
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  const ua = (c.req.header('User-Agent') ?? '').slice(0, 200);

  await c.env.DB.prepare(
    'INSERT INTO sessions (id, email, token_hash, expires_at, created_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(sessionId, normalized, tokenHash, expiresAt, now.toISOString(), now.toISOString(), ua)
    .run();

  const https = isHttpsRequest(c.req.url, c.env);
  setCookie(c, cookieName(c.req.url, c.env), rawToken, {
    httpOnly: true,
    secure: https,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return { sessionId, rawToken };
}

export async function resolveSession(c: Context<AppBindings>): Promise<SessionContext | null> {
  const rawToken =
    getCookie(c, SESSION_COOKIE_HTTPS) ?? getCookie(c, SESSION_COOKIE_DEV) ?? '';
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const row = await c.env.DB.prepare(
    'SELECT id, email, expires_at FROM sessions WHERE token_hash = ? LIMIT 1'
  )
    .bind(tokenHash)
    .first<{ id: string; email: string; expires_at: string }>();

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(row.id).run();
    return null;
  }

  // Always re-check allowlist on every request so revocations take effect immediately.
  const user = await lookupActiveAllowlist(c.env.DB, row.email);
  if (!user) return null;

  return { sessionId: row.id, user };
}

export async function clearSession(c: Context<AppBindings>): Promise<void> {
  const rawToken =
    getCookie(c, SESSION_COOKIE_HTTPS) ?? getCookie(c, SESSION_COOKIE_DEV) ?? '';
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  const https = isHttpsRequest(c.req.url, c.env);
  deleteCookie(c, SESSION_COOKIE_HTTPS, { path: '/', secure: true });
  deleteCookie(c, SESSION_COOKIE_DEV, { path: '/', secure: https });
}

export function hasAdminBearerToken(c: Context<AppBindings>): boolean {
  const expected = (c.env.ADMIN_TOKEN ?? '').trim();
  if (!expected) return false;
  const auth = c.req.header('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const provided = auth.slice(7).trim();
  return provided.length > 0 && timingSafeEqual(provided, expected);
}

export function isSameOriginMutation(c: Context<AppBindings>): boolean {
  const origin = c.req.header('Origin');
  if (!origin) return true;
  return origin === getPublicOrigin(c.req.url, c.env);
}

export function isGoogleOAuthConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
}

export function isResendConfigured(env: Env): boolean {
  return Boolean(
    (env.EMAIL && env.EMAIL_FROM_ADDRESS?.trim()) || env.RESEND_API_KEY?.trim()
  );
}

export async function createGoogleAuthUrl(c: Context<AppBindings>, redirectTo = '/'): Promise<string> {
  const state = randomHex(24);
  const safeRedirect = redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/';
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();
  await c.env.DB.prepare(
    'INSERT INTO oauth_states (state, redirect_to, expires_at) VALUES (?, ?, ?)'
  )
    .bind(state, safeRedirect, expiresAt)
    .run();

  const origin = getPublicOrigin(c.req.url, c.env);
  const params = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: `${origin}/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function consumeOAuthState(db: D1Database, state: string): Promise<string | null> {
  if (!state) return null;
  const row = await db
    .prepare('SELECT state, redirect_to, expires_at FROM oauth_states WHERE state = ? LIMIT 1')
    .bind(state)
    .first<{ state: string; redirect_to: string; expires_at: string }>();
  if (!row) return null;
  await db.prepare('DELETE FROM oauth_states WHERE state = ?').bind(state).run();
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  return row.redirect_to;
}

export async function exchangeGoogleCodeForEmail(
  env: Env,
  reqUrl: string,
  code: string
): Promise<{ email: string; verified: boolean } | null> {
  const origin = getPublicOrigin(reqUrl, env);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!.trim(),
      client_secret: env.GOOGLE_CLIENT_SECRET!.trim(),
      redirect_uri: `${origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) return null;

  const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) return null;
  const profile = (await userRes.json()) as { email?: string; email_verified?: boolean };
  if (!profile.email) return null;
  return {
    email: normalizeEmail(profile.email),
    verified: Boolean(profile.email_verified),
  };
}

export async function createEmailOtpChallenge(
  env: Env,
  reqUrl: string,
  rawEmail: string
): Promise<{ sent: boolean; reason?: string }> {
  const email = normalizeEmail(rawEmail);
  const entry = await lookupActiveAllowlist(env.DB, email);
  if (!entry) {
    // Do not leak allowlist membership.
    return { sent: false, reason: 'not_allowlisted' };
  }
  if (!isResendConfigured(env)) {
    return { sent: false, reason: 'resend_unconfigured' };
  }

  const code = randomDigits(6);
  const magicToken = randomHex(24);
  const codeHash = await sha256Hex(`${email}:${code}`);
  const tokenHash = await sha256Hex(magicToken);
  const id = newId('otp');
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  await env.DB.prepare(
    'INSERT INTO otp_challenges (id, email, code_hash, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(id, email, codeHash, tokenHash, expiresAt)
    .run();

  const origin = getPublicOrigin(reqUrl, env);
  const verifyUrl = `${origin}/auth/email/verify?token=${encodeURIComponent(magicToken)}`;
  const subject = `NYASB sign-in code: ${code}`;
  const text = [
    'Use this one-time code to sign in to NYASB Private Releases:',
    '',
    `  ${code}`,
    '',
    'Or open this sign-in link (valid for 15 minutes):',
    verifyUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');
  const html = [
    '<div style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;max-width:480px;margin:0 auto;color:#111827">',
    '<p style="font-size:14px;color:#4b5563">Use this one-time code to sign in to <strong>NYASB Private Releases</strong>:</p>',
    `<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0">${code}</p>`,
    `<p style="margin:20px 0"><a href="${verifyUrl}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">Sign in to NYASB Releases</a></p>`,
    '<p style="font-size:12px;color:#6b7280">This link and code expire in 15 minutes. If you did not request this, you can ignore this email.</p>',
    '</div>',
  ].join('');

  if (env.EMAIL && env.EMAIL_FROM_ADDRESS?.trim()) {
    try {
      await env.EMAIL.send({
        to: email,
        from: {
          email: env.EMAIL_FROM_ADDRESS.trim(),
          name: env.EMAIL_FROM_NAME?.trim() || 'NYASB Releases',
        },
        subject,
        html,
        text,
      });
      return { sent: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'email_send_failed';
      return { sent: false, reason: `cf_email_error:${msg}` };
    }
  }

  const from = env.RESEND_FROM?.trim() || 'NYASB Private Releases <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY!.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      html,
      text,
    }),
  });

  if (!res.ok) {
    return { sent: false, reason: `resend_http_${res.status}` };
  }
  return { sent: true };
}

export async function verifyEmailOtpCode(
  db: D1Database,
  rawEmail: string,
  rawCode: string
): Promise<AllowlistEntry | null> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.trim().replace(/\s+/g, '');
  if (!email || !/^\d{6}$/.test(code)) return null;

  const codeHash = await sha256Hex(`${email}:${code}`);
  const row = await db
    .prepare(
      `SELECT id, email, expires_at
       FROM otp_challenges
       WHERE email = ? AND code_hash = ? AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .bind(email, codeHash)
    .first<{ id: string; email: string; expires_at: string }>();

  if (!row || Date.parse(row.expires_at) <= Date.now()) return null;

  await db
    .prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), row.id)
    .run();

  return lookupActiveAllowlist(db, row.email);
}

export async function verifyEmailMagicToken(
  db: D1Database,
  rawToken: string
): Promise<AllowlistEntry | null> {
  const token = rawToken.trim();
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT id, email, expires_at
       FROM otp_challenges
       WHERE token_hash = ? AND consumed_at IS NULL
       LIMIT 1`
    )
    .bind(tokenHash)
    .first<{ id: string; email: string; expires_at: string }>();

  if (!row || Date.parse(row.expires_at) <= Date.now()) return null;

  await db
    .prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), row.id)
    .run();

  return lookupActiveAllowlist(db, row.email);
}
