import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AllowlistEntry, AllowlistRole, AppBindings, AppKind, AppRecord, ReleaseChannel, ReleaseRecord } from './types';
import {
  canAccessApp,
  clearSession,
  consumeOAuthState,
  createEmailOtpChallenge,
  createGoogleAuthUrl,
  createSession,
  exchangeGoogleCodeForEmail,
  getPublicOrigin,
  hasAdminBearerToken,
  isGoogleOAuthConfigured,
  isResendConfigured,
  isSameOriginMutation,
  lookupActiveAllowlist,
  parseAllowlistRow,
  resolveSession,
  verifyEmailMagicToken,
  verifyEmailOtpCode,
} from './auth';
import { compareSemver, hmacSignHex, hmacVerifyHex, newId, normalizeEmail, randomHex, sha256Hex, slugify } from './crypto';
import { renderLoginGate, renderPortalPage } from './ui';

const app = new Hono<AppBindings>();

// Strict anti-indexing and anti-caching headers on every response.
app.use('*', async (c, next) => {
  await next();
  c.header('X-Robots-Tag', 'noindex, nofollow, noarchive');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('X-Content-Type-Options', 'nosniff');
  if (!c.res.headers.has('Cache-Control')) {
    c.header('Cache-Control', 'no-store');
  }
});

app.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /\n'));

app.get('/health', (c) => c.json({ ok: true, service: 'nyasb-downloads' }));

function mapAppRow(row: {
  slug: string;
  name: string;
  kind: AppKind;
  tagline: string;
  description: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}): AppRecord {
  return {
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    tagline: row.tagline,
    description: row.description,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReleaseRow(row: {
  id: string;
  app_slug: string;
  version: string;
  build_number: string;
  channel: ReleaseChannel;
  platform: string;
  file_name: string;
  r2_key: string | null;
  external_url: string | null;
  size_bytes: number;
  sha256: string;
  notes: string;
  updater_r2_key: string | null;
  updater_signature: string | null;
  published_by: string;
  created_at: string;
  archived_at: string | null;
}): ReleaseRecord {
  return {
    id: row.id,
    appSlug: row.app_slug,
    version: row.version,
    buildNumber: row.build_number,
    channel: row.channel,
    platform: row.platform,
    fileName: row.file_name,
    r2Key: row.r2_key,
    externalUrl: row.external_url,
    sizeBytes: row.size_bytes,
    sha256: row.sha256,
    notes: row.notes,
    updaterR2Key: row.updater_r2_key,
    updaterSignature: row.updater_signature,
    publishedBy: row.published_by,
    createdAt: row.created_at,
    archivedAt: row.archived_at,
  };
}

function mapTauriTargetToPlatforms(target: string, arch: string): string[] {
  const t = target.toLowerCase();
  const a = arch.toLowerCase();
  if (t === 'darwin' || t === 'macos') {
    if (a === 'aarch64' || a === 'arm64') return ['macos-arm64', 'macos-universal'];
    if (a === 'x86_64' || a === 'x64') return ['macos-x64', 'macos-universal'];
    return ['macos-universal', 'macos-arm64'];
  }
  if (t === 'windows') return ['windows-x64'];
  if (t === 'linux') return ['linux-x64'];
  return [`${t}-${a}`];
}

async function requireAdmin(
  c: Context<AppBindings>
): Promise<{ actor: string } | Response> {
  if (hasAdminBearerToken(c)) {
    return { actor: 'api-token' };
  }
  if (c.req.method !== 'GET' && !isSameOriginMutation(c)) {
    return c.json({ error: 'Cross-origin request rejected' }, 403);
  }
  const session = await resolveSession(c);
  if (!session || session.user.role !== 'admin') {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  return { actor: session.user.email };
}

// =============================================================================
// Auth Routes (Google OAuth + Resend Email Magic Link / OTP)
// =============================================================================

app.get('/auth/google/start', async (c) => {
  if (!isGoogleOAuthConfigured(c.env)) {
    return c.redirect('/?error=google_unconfigured');
  }
  const url = await createGoogleAuthUrl(c, c.req.query('next') ?? '/');
  return c.redirect(url);
});

app.get('/auth/google/callback', async (c) => {
  if (!isGoogleOAuthConfigured(c.env)) {
    return c.redirect('/?error=google_unconfigured');
  }
  const code = c.req.query('code') ?? '';
  const state = c.req.query('state') ?? '';
  const redirectTo = await consumeOAuthState(c.env.DB, state);
  if (!redirectTo || !code) {
    return c.redirect('/?error=invalid_state');
  }

  const profile = await exchangeGoogleCodeForEmail(c.env, c.req.url, code);
  if (!profile || !profile.verified) {
    return c.redirect('/?error=google_failed');
  }

  const entry = await lookupActiveAllowlist(c.env.DB, profile.email);
  if (!entry) {
    return c.redirect('/?error=not_invited');
  }

  await createSession(c, entry.email);
  return c.redirect(redirectTo);
});

app.post('/auth/email/start', async (c) => {
  if (!isSameOriginMutation(c)) {
    return c.text('Forbidden', 403);
  }
  const contentType = c.req.header('Content-Type') ?? '';
  let email = '';
  if (contentType.includes('application/json')) {
    const body = (await c.req.json().catch(() => ({}))) as { email?: string };
    email = normalizeEmail(body.email ?? '');
  } else {
    const fd = await c.req.formData();
    email = normalizeEmail(String(fd.get('email') ?? ''));
  }

  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await createEmailOtpChallenge(c.env, c.req.url, email);
  }

  if (contentType.includes('application/json')) {
    return c.json({
      ok: true,
      message: 'If this email is on the invite list, check your inbox for a 6-digit code and sign-in link.',
    });
  }
  return c.redirect(`/?notice=code_sent&email=${encodeURIComponent(email)}`);
});

app.get('/auth/email/verify', async (c) => {
  const token = c.req.query('token') ?? '';
  const user = await verifyEmailMagicToken(c.env.DB, token);
  if (!user) {
    return c.redirect('/?error=invalid_code');
  }
  await createSession(c, user.email);
  return c.redirect('/');
});

app.post('/auth/email/verify', async (c) => {
  if (!isSameOriginMutation(c)) {
    return c.text('Forbidden', 403);
  }
  const contentType = c.req.header('Content-Type') ?? '';
  let email = '';
  let code = '';
  if (contentType.includes('application/json')) {
    const body = (await c.req.json().catch(() => ({}))) as { email?: string; code?: string };
    email = body.email ?? '';
    code = body.code ?? '';
  } else {
    const fd = await c.req.formData();
    email = String(fd.get('email') ?? '');
    code = String(fd.get('code') ?? '');
  }

  const user = await verifyEmailOtpCode(c.env.DB, email, code);
  if (!user) {
    if (contentType.includes('application/json')) {
      return c.json({ error: 'Invalid or expired sign-in code' }, 401);
    }
    return c.redirect(`/?error=invalid_code&email=${encodeURIComponent(normalizeEmail(email))}`);
  }

  await createSession(c, user.email);
  if (contentType.includes('application/json')) {
    return c.json({ ok: true, email: user.email, role: user.role });
  }
  return c.redirect('/');
});

app.post('/auth/logout', async (c) => {
  await clearSession(c);
  return c.redirect('/');
});

// =============================================================================
// Main Portal Page (Strictly Gated)
// =============================================================================

const ERROR_MESSAGES: Record<string, string> = {
  not_invited: 'This account is not on the invite list. Contact Spencer or Sam for access.',
  invalid_code: 'Invalid or expired sign-in link or 6-digit code.',
  invalid_state: 'Sign-in session expired. Please try again.',
  google_failed: 'Google sign-in could not verify your account. Please try again.',
  google_unconfigured: 'Google sign-in is not configured on this server yet.',
};

const NOTICE_MESSAGES: Record<string, string> = {
  code_sent: 'If your email is on the invite list, check your inbox for a 6-digit code and sign-in link.',
};

app.get('/', async (c) => {
  const session = await resolveSession(c);
  if (!session) {
    const errKey = c.req.query('error') ?? '';
    const noticeKey = c.req.query('notice') ?? '';
    return c.html(
      renderLoginGate({
        googleEnabled: isGoogleOAuthConfigured(c.env),
        emailEnabled: isResendConfigured(c.env),
        error: ERROR_MESSAGES[errKey],
        notice: NOTICE_MESSAGES[noticeKey],
        prefillEmail: c.req.query('email') ?? '',
      }),
      200
    );
  }

  const allAppsRes = await c.env.DB.prepare(
    'SELECT slug, name, kind, tagline, description, sort_order, created_at, updated_at FROM apps ORDER BY sort_order ASC, name ASC'
  ).all<any>();
  const allApps = (allAppsRes.results ?? []).map(mapAppRow);
  const visibleApps = allApps.filter((a) => canAccessApp(session.user, a.slug));

  const releasesRes = await c.env.DB.prepare(
    `SELECT id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
            size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at, archived_at
     FROM releases
     WHERE archived_at IS NULL
     ORDER BY created_at DESC`
  ).all<any>();

  const releasesByApp: Record<string, ReleaseRecord[]> = {};
  for (const row of releasesRes.results ?? []) {
    const rel = mapReleaseRow(row);
    if (!canAccessApp(session.user, rel.appSlug)) continue;
    (releasesByApp[rel.appSlug] ??= []).push(rel);
  }

  let adminData:
    | {
        allowlist: AllowlistEntry[];
        allApps: AppRecord[];
        updaterTokens: Array<{
          id: string;
          app_slug: string;
          label: string;
          created_at: string;
          revoked_at: string | null;
        }>;
        audit: Array<{
          id: string;
          email: string;
          app_slug: string;
          platform: string;
          version: string;
          downloaded_at: string;
        }>;
      }
    | undefined;

  if (session.user.role === 'admin') {
    const [allowRows, tokRows, auditRows] = await Promise.all([
      c.env.DB.prepare(
        'SELECT email, role, allowed_apps, display_name, note, expires_at, created_at, updated_at FROM allowlist ORDER BY role ASC, email ASC'
      ).all<any>(),
      c.env.DB.prepare(
        'SELECT id, app_slug, label, created_at, revoked_at FROM updater_tokens ORDER BY created_at DESC LIMIT 50'
      ).all<any>(),
      c.env.DB.prepare(
        'SELECT id, email, app_slug, platform, version, downloaded_at FROM download_audit ORDER BY downloaded_at DESC LIMIT 50'
      ).all<any>(),
    ]);
    adminData = {
      allowlist: (allowRows.results ?? []).map(parseAllowlistRow),
      allApps,
      updaterTokens: tokRows.results ?? [],
      audit: auditRows.results ?? [],
    };
  }

  return c.html(
    renderPortalPage({
      user: session.user,
      apps: visibleApps,
      releasesByApp,
      adminData,
    })
  );
});

// =============================================================================
// Authenticated User API + Private R2 Download Stream
// =============================================================================

app.get('/api/catalog', async (c) => {
  const session = await resolveSession(c);
  if (!session) return c.json({ error: 'Unauthorized' }, 401);

  const [appsRes, relRes] = await Promise.all([
    c.env.DB.prepare(
      'SELECT slug, name, kind, tagline, description, sort_order, created_at, updated_at FROM apps ORDER BY sort_order ASC, name ASC'
    ).all<any>(),
    c.env.DB.prepare(
      `SELECT id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
              size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at, archived_at
       FROM releases WHERE archived_at IS NULL ORDER BY created_at DESC`
    ).all<any>(),
  ]);

  const apps = (appsRes.results ?? [])
    .map(mapAppRow)
    .filter((a) => canAccessApp(session.user, a.slug));
  const releases = (relRes.results ?? [])
    .map(mapReleaseRow)
    .filter((r) => canAccessApp(session.user, r.appSlug))
    .map((r) => ({
      id: r.id,
      appSlug: r.appSlug,
      version: r.version,
      buildNumber: r.buildNumber,
      channel: r.channel,
      platform: r.platform,
      fileName: r.fileName,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      notes: r.notes,
      downloadPath: `/d/${r.id}`,
      isExternal: Boolean(r.externalUrl && !r.r2Key),
      createdAt: r.createdAt,
    }));

  return c.json({
    user: { email: session.user.email, role: session.user.role, allowedApps: session.user.allowedApps },
    apps,
    releases,
  });
});

app.get('/d/:releaseId', async (c) => {
  const session = await resolveSession(c);
  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const releaseId = c.req.param('releaseId');
  const row = await c.env.DB.prepare(
    `SELECT id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
            size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at, archived_at
     FROM releases WHERE id = ? AND archived_at IS NULL LIMIT 1`
  )
    .bind(releaseId)
    .first<any>();

  if (!row) return c.json({ error: 'Not found' }, 404);
  const release = mapReleaseRow(row);
  if (!canAccessApp(session.user, release.appSlug)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown';
  const ipHash = (await sha256Hex(ip)).slice(0, 24);
  await c.env.DB.prepare(
    'INSERT INTO download_audit (id, email, app_slug, release_id, platform, version, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(newId('aud'), session.user.email, release.appSlug, release.id, release.platform, release.version, ipHash)
    .run();

  if (release.externalUrl && !release.r2Key) {
    return c.redirect(release.externalUrl, 302);
  }
  if (!release.r2Key) {
    return c.json({ error: 'Release artifact missing' }, 404);
  }

  const object = await c.env.BUCKET.get(release.r2Key, { range: c.req.raw.headers });
  if (!object) {
    return c.json({ error: 'Artifact not found in storage' }, 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const safeName = (release.fileName || `${release.appSlug}-${release.version}`).replace(/["\\\r\n]/g, '_');
  headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
  headers.set('Content-Length', String(object.size));

  return new Response(object.body, {
    status: c.req.header('Range') ? 206 : 200,
    headers,
  });
});

// =============================================================================
// Authenticated Tauri v2 Auto-Updater Endpoints
// =============================================================================

async function authorizeUpdater(c: Context<AppBindings>, appSlug: string): Promise<boolean> {
  if (hasAdminBearerToken(c)) return true;

  const auth = c.req.header('Authorization') ?? '';
  if (auth.startsWith('Bearer ')) {
    const raw = auth.slice(7).trim();
    if (raw) {
      const hash = await sha256Hex(raw);
      const row = await c.env.DB.prepare(
        'SELECT id FROM updater_tokens WHERE app_slug = ? AND token_hash = ? AND revoked_at IS NULL LIMIT 1'
      )
        .bind(appSlug, hash)
        .first<{ id: string }>();
      if (row) return true;
    }
  }

  const session = await resolveSession(c);
  if (session && canAccessApp(session.user, appSlug)) return true;
  return false;
}

app.get('/api/updates/:appSlug/:target/:arch/:currentVersion', async (c) => {
  const appSlug = slugify(c.req.param('appSlug'));
  if (!(await authorizeUpdater(c, appSlug))) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const target = c.req.param('target');
  const arch = c.req.param('arch');
  const currentVersion = c.req.param('currentVersion');
  const platforms = mapTauriTargetToPlatforms(target, arch);
  const placeholders = platforms.map(() => '?').join(', ');

  const rows = await c.env.DB.prepare(
    `SELECT id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
            size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at, archived_at
     FROM releases
     WHERE app_slug = ? AND platform IN (${placeholders})
       AND archived_at IS NULL
       AND updater_r2_key IS NOT NULL AND updater_r2_key != ''
       AND updater_signature IS NOT NULL AND updater_signature != ''
     ORDER BY created_at DESC
     LIMIT 25`
  )
    .bind(appSlug, ...platforms)
    .all<any>();

  const candidates = (rows.results ?? []).map(mapReleaseRow);
  let best: ReleaseRecord | null = null;
  for (const rel of candidates) {
    if (compareSemver(rel.version, currentVersion) > 0) {
      if (!best || compareSemver(rel.version, best.version) > 0) {
        best = rel;
      }
    }
  }

  if (!best) {
    return c.body(null, 204);
  }

  // Mint a 10-minute HMAC-signed URL bound to this release's updater tarball.
  const exp = Math.floor(Date.now() / 1000) + 600;
  const sig = await hmacSignHex(c.env.SESSION_SECRET, `upd:${best.id}:${exp}`);
  const origin = getPublicOrigin(c.req.url, c.env);

  return c.json({
    version: best.version,
    notes: best.notes || `Boards ${best.version}`,
    pub_date: best.createdAt,
    url: `${origin}/u/${encodeURIComponent(best.id)}?exp=${exp}&sig=${sig}`,
    signature: best.updaterSignature,
  });
});

app.get('/u/:releaseId', async (c) => {
  const releaseId = c.req.param('releaseId');
  const exp = Number(c.req.query('exp') ?? '0');
  const sig = c.req.query('sig') ?? '';
  if (!exp || exp < Math.floor(Date.now() / 1000) || !sig) {
    return c.json({ error: 'Expired or invalid update link' }, 401);
  }
  const valid = await hmacVerifyHex(c.env.SESSION_SECRET, `upd:${releaseId}:${exp}`, sig);
  if (!valid) {
    return c.json({ error: 'Invalid update signature' }, 401);
  }

  const row = await c.env.DB.prepare(
    'SELECT updater_r2_key, app_slug, version FROM releases WHERE id = ? AND archived_at IS NULL LIMIT 1'
  )
    .bind(releaseId)
    .first<{ updater_r2_key: string | null; app_slug: string; version: string }>();

  if (!row?.updater_r2_key) {
    return c.json({ error: 'Update artifact not found' }, 404);
  }

  const object = await c.env.BUCKET.get(row.updater_r2_key);
  if (!object) {
    return c.json({ error: 'Update artifact missing in storage' }, 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Content-Length', String(object.size));
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return new Response(object.body, { status: 200, headers });
});

// =============================================================================
// Admin & CI Management API
// =============================================================================

app.get('/api/admin/overview', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const [appsRes, relRes, allowRes, tokRes, auditRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM apps ORDER BY sort_order ASC, name ASC').all<any>(),
    c.env.DB.prepare('SELECT * FROM releases ORDER BY created_at DESC LIMIT 100').all<any>(),
    c.env.DB.prepare('SELECT * FROM allowlist ORDER BY role ASC, email ASC').all<any>(),
    c.env.DB.prepare('SELECT id, app_slug, label, created_at, revoked_at FROM updater_tokens ORDER BY created_at DESC').all<any>(),
    c.env.DB.prepare('SELECT * FROM download_audit ORDER BY downloaded_at DESC LIMIT 100').all<any>(),
  ]);

  return c.json({
    apps: (appsRes.results ?? []).map(mapAppRow),
    releases: (relRes.results ?? []).map(mapReleaseRow),
    allowlist: (allowRes.results ?? []).map(parseAllowlistRow),
    updaterTokens: tokRes.results ?? [],
    audit: auditRes.results ?? [],
  });
});

app.post('/api/admin/apps', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const body = (await c.req.json().catch(() => ({}))) as {
    slug?: string;
    name?: string;
    kind?: AppKind;
    tagline?: string;
    description?: string;
    sortOrder?: number;
  };
  const slug = slugify(body.slug ?? '');
  const name = (body.name ?? '').trim();
  const kind: AppKind = body.kind === 'game' ? 'game' : 'app';
  if (!slug || !name) {
    return c.json({ error: 'slug and name are required' }, 400);
  }
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO apps (slug, name, kind, tagline, description, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET
       name = excluded.name,
       kind = excluded.kind,
       tagline = excluded.tagline,
       description = excluded.description,
       sort_order = excluded.sort_order,
       updated_at = excluded.updated_at`
  )
    .bind(
      slug,
      name,
      kind,
      (body.tagline ?? '').trim(),
      (body.description ?? '').trim(),
      Number.isFinite(body.sortOrder) ? Number(body.sortOrder) : 100,
      now,
      now
    )
    .run();

  return c.json({ ok: true, slug, name, kind }, 201);
});

app.post('/api/admin/allowlist', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    role?: AllowlistRole;
    allowedApps?: string[];
    displayName?: string;
    note?: string;
    expiresAt?: string | null;
  };
  const email = normalizeEmail(body.email ?? '');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: 'Valid email is required' }, 400);
  }
  const role: AllowlistRole = body.role === 'admin' ? 'admin' : 'tester';
  const rawApps = Array.isArray(body.allowedApps) ? body.allowedApps : role === 'admin' ? ['*'] : [];
  const allowedApps = rawApps
    .map((s) => (s.trim() === '*' ? '*' : slugify(s)))
    .filter(Boolean);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO allowlist (email, role, allowed_apps, display_name, note, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       role = excluded.role,
       allowed_apps = excluded.allowed_apps,
       display_name = excluded.display_name,
       note = excluded.note,
       expires_at = excluded.expires_at,
       updated_at = excluded.updated_at`
  )
    .bind(
      email,
      role,
      JSON.stringify(allowedApps),
      (body.displayName ?? '').trim(),
      (body.note ?? '').trim(),
      body.expiresAt ? String(body.expiresAt).trim() : null,
      now,
      now
    )
    .run();

  return c.json({ ok: true, email, role, allowedApps }, 201);
});

app.delete('/api/admin/allowlist/:email', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const email = normalizeEmail(decodeURIComponent(c.req.param('email')));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM allowlist WHERE email = ?').bind(email),
    c.env.DB.prepare('DELETE FROM sessions WHERE email = ?').bind(email),
  ]);
  return c.json({ ok: true, email });
});

app.post('/api/admin/updater-tokens', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const body = (await c.req.json().catch(() => ({}))) as { appSlug?: string; label?: string };
  const appSlug = slugify(body.appSlug ?? '');
  const label = (body.label ?? 'default').trim().slice(0, 80) || 'default';
  if (!appSlug) return c.json({ error: 'appSlug is required' }, 400);

  const id = newId('utk');
  const rawToken = `nydl_${randomHex(24)}`;
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    'INSERT INTO updater_tokens (id, app_slug, label, token_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(id, appSlug, label, tokenHash, now)
    .run();

  return c.json({ ok: true, id, appSlug, label, token: rawToken, createdAt: now }, 201);
});

app.delete('/api/admin/updater-tokens/:id', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const id = c.req.param('id');
  await c.env.DB.prepare('UPDATE updater_tokens SET revoked_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), id)
    .run();
  return c.json({ ok: true, id });
});

// Register metadata-only release (TestFlight link OR large build pre-uploaded to R2 via wrangler r2 object put).
app.post('/api/admin/releases', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const body = (await c.req.json().catch(() => ({}))) as {
    appSlug?: string;
    version?: string;
    buildNumber?: string;
    channel?: ReleaseChannel;
    platform?: string;
    fileName?: string;
    r2Key?: string | null;
    externalUrl?: string | null;
    sizeBytes?: number;
    sha256?: string;
    notes?: string;
    updaterR2Key?: string | null;
    updaterSignature?: string | null;
  };

  const appSlug = slugify(body.appSlug ?? '');
  const version = (body.version ?? '').trim();
  const platform = slugify(body.platform ?? '');
  const channel: ReleaseChannel =
    body.channel === 'playtest' || body.channel === 'beta' ? body.channel : 'internal';

  if (!appSlug || !version || !platform) {
    return c.json({ error: 'appSlug, version, and platform are required' }, 400);
  }
  if (!body.r2Key && !body.externalUrl) {
    return c.json({ error: 'Either r2Key or externalUrl is required' }, 400);
  }

  const id = newId('rel');
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO releases (
      id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
      size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      appSlug,
      version,
      (body.buildNumber ?? '').trim(),
      channel,
      platform,
      (body.fileName ?? '').trim(),
      body.r2Key?.trim() || null,
      body.externalUrl?.trim() || null,
      Number(body.sizeBytes ?? 0) || 0,
      (body.sha256 ?? '').trim().toLowerCase(),
      (body.notes ?? '').trim(),
      body.updaterR2Key?.trim() || null,
      body.updaterSignature?.trim() || null,
      auth.actor,
      now
    )
    .run();

  return c.json({ ok: true, id, appSlug, version, platform, channel, createdAt: now }, 201);
});

// Direct binary upload into private R2 (for files <= 90 MB; use wrangler r2 object put + POST /api/admin/releases for multi-GB games).
app.put('/api/admin/objects/:key{.+}', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const key = c.req.param('key').replace(/^\/+/, '');
  if (!key || key.includes('..')) {
    return c.json({ error: 'Invalid object key' }, 400);
  }

  const buf = await c.req.arrayBuffer();
  const sha256 = await sha256Hex(buf);
  const contentType = c.req.header('Content-Type') ?? 'application/octet-stream';

  await c.env.BUCKET.put(key, buf, {
    httpMetadata: { contentType },
    customMetadata: { sha256, uploadedBy: auth.actor },
  });

  return c.json({ ok: true, key, sizeBytes: buf.byteLength, sha256 }, 201);
});

app.delete('/api/admin/releases/:releaseId', async (c) => {
  const auth = await requireAdmin(c);
  if (auth instanceof Response) return auth;

  const releaseId = c.req.param('releaseId');
  await c.env.DB.prepare('UPDATE releases SET archived_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), releaseId)
    .run();
  return c.json({ ok: true, releaseId });
});

export default app;
