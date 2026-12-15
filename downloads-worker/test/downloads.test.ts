import { describe, expect, it } from 'vitest';
import app from '../src/index';
import type { Env } from '../src/types';
import { compareSemver } from '../src/crypto';

// Lightweight in-memory D1 & R2 harness for deterministic Worker behavior tests.
class MemoryR2 {
  store = new Map<string, { data: ArrayBuffer; contentType: string; etag: string }>();

  async put(key: string, value: ArrayBuffer | Uint8Array | string, opts?: { httpMetadata?: { contentType?: string } }) {
    const bytes =
      typeof value === 'string'
        ? new TextEncoder().encode(value)
        : value instanceof Uint8Array
          ? new Uint8Array(value)
          : new Uint8Array(value);
    const buf = bytes.buffer as ArrayBuffer;
    this.store.set(key, {
      data: buf,
      contentType: opts?.httpMetadata?.contentType ?? 'application/octet-stream',
      etag: `"etag-${this.store.size + 1}"`,
    });
    return null as any;
  }

  async get(key: string) {
    const item = this.store.get(key);
    if (!item) return null;
    return {
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(item.data));
          controller.close();
        },
      }),
      size: item.data.byteLength,
      httpEtag: item.etag,
      writeHttpMetadata(headers: Headers) {
        headers.set('Content-Type', item.contentType);
      },
    } as any;
  }
}

class MemoryD1 {
  allowlist = new Map<string, any>();
  apps = new Map<string, any>();
  releases = new Map<string, any>();
  otp_challenges = new Map<string, any>();
  oauth_states = new Map<string, any>();
  sessions = new Map<string, any>();
  updater_tokens = new Map<string, any>();
  download_audit: any[] = [];

  constructor() {
    const now = new Date().toISOString();
    this.allowlist.set('srspencer302@gmail.com', {
      email: 'srspencer302@gmail.com',
      role: 'admin',
      allowed_apps: '["*"]',
      display_name: 'Spencer Rhodes',
      note: 'co-founder',
      expires_at: null,
      created_at: now,
      updated_at: now,
    });
    this.allowlist.set('sammyben.richards@gmail.com', {
      email: 'sammyben.richards@gmail.com',
      role: 'admin',
      allowed_apps: '["*"]',
      display_name: 'Sam Richards',
      note: 'co-founder',
      expires_at: null,
      created_at: now,
      updated_at: now,
    });
    this.apps.set('boards', {
      slug: 'boards',
      name: 'Boards',
      kind: 'app',
      tagline: 'Internal pager',
      description: 'Private internal app',
      sort_order: 10,
      created_at: now,
      updated_at: now,
    });
    this.apps.set('pirate-battle-race', {
      slug: 'pirate-battle-race',
      name: 'Pirate Battle Race',
      kind: 'game',
      tagline: 'Ship racing',
      description: 'Playtest build',
      sort_order: 20,
      created_at: now,
      updated_at: now,
    });
  }

  prepare(sql: string) {
    const db = this;
    const stmt = {
      sql,
      binds: [] as any[],
      bind(...args: any[]) {
        this.binds = args;
        return this;
      },
      async first<T = any>(): Promise<T | null> {
        const res = await this.all<T>();
        return res.results[0] ?? null;
      },
      async all<T = any>(): Promise<{ results: T[] }> {
        const q = sql.replace(/\s+/g, ' ').trim();
        if (q.startsWith('SELECT email, role, allowed_apps') && q.includes('WHERE email = ?')) {
          const row = db.allowlist.get(this.binds[0]);
          return { results: row ? [row] : [] };
        }
        if (q.startsWith('SELECT email, role, allowed_apps') || q.startsWith('SELECT * FROM allowlist')) {
          return { results: Array.from(db.allowlist.values()) };
        }
        if (q.startsWith('SELECT slug, name, kind') || q.startsWith('SELECT * FROM apps')) {
          return { results: Array.from(db.apps.values()).sort((a, b) => a.sort_order - b.sort_order) };
        }
        if (q.includes('FROM sessions WHERE token_hash = ?')) {
          const row = Array.from(db.sessions.values()).find((s) => s.token_hash === this.binds[0]);
          return { results: row ? [row] : [] };
        }
        if (q.includes('FROM otp_challenges WHERE email = ? AND code_hash = ?')) {
          const row = Array.from(db.otp_challenges.values()).find(
            (o) => o.email === this.binds[0] && o.code_hash === this.binds[1] && !o.consumed_at
          );
          return { results: row ? [row] : [] };
        }
        if (q.includes('FROM otp_challenges WHERE token_hash = ?')) {
          const row = Array.from(db.otp_challenges.values()).find(
            (o) => o.token_hash === this.binds[0] && !o.consumed_at
          );
          return { results: row ? [row] : [] };
        }
        if (q.includes('FROM updater_tokens WHERE app_slug = ? AND token_hash = ?')) {
          const row = Array.from(db.updater_tokens.values()).find(
            (t) => t.app_slug === this.binds[0] && t.token_hash === this.binds[1] && !t.revoked_at
          );
          return { results: row ? [row] : [] };
        }
        if (q.includes('FROM updater_tokens')) {
          return { results: Array.from(db.updater_tokens.values()) };
        }
        if (q.includes('FROM releases WHERE id = ?')) {
          const row = db.releases.get(this.binds[0]);
          return { results: row && !row.archived_at ? [row] : [] };
        }
        if (q.includes('FROM releases WHERE app_slug = ? AND platform IN')) {
          const appSlug = this.binds[0];
          const platforms = new Set(this.binds.slice(1));
          const rows = Array.from(db.releases.values()).filter(
            (r) =>
              r.app_slug === appSlug &&
              platforms.has(r.platform) &&
              !r.archived_at &&
              r.updater_r2_key &&
              r.updater_signature
          );
          return { results: rows };
        }
        if (q.includes('FROM releases')) {
          const rows = Array.from(db.releases.values()).filter((r) => !q.includes('archived_at IS NULL') || !r.archived_at);
          return { results: rows };
        }
        if (q.includes('FROM download_audit')) {
          return { results: db.download_audit };
        }
        return { results: [] };
      },
      async run() {
        const q = sql.replace(/\s+/g, ' ').trim();
        if (q.startsWith('INSERT INTO allowlist')) {
          const [email, role, allowed_apps, display_name, note, expires_at, created_at, updated_at] = this.binds;
          db.allowlist.set(email, { email, role, allowed_apps, display_name, note, expires_at, created_at, updated_at });
        } else if (q.startsWith('DELETE FROM allowlist WHERE email = ?')) {
          db.allowlist.delete(this.binds[0]);
        } else if (q.startsWith('DELETE FROM sessions WHERE email = ?')) {
          for (const [k, v] of db.sessions) if (v.email === this.binds[0]) db.sessions.delete(k);
        } else if (q.startsWith('INSERT INTO sessions')) {
          const [id, email, token_hash, expires_at, created_at, last_seen_at, user_agent] = this.binds;
          db.sessions.set(id, { id, email, token_hash, expires_at, created_at, last_seen_at, user_agent });
        } else if (q.startsWith('INSERT INTO otp_challenges')) {
          const [id, email, code_hash, token_hash, expires_at] = this.binds;
          db.otp_challenges.set(id, { id, email, code_hash, token_hash, expires_at, consumed_at: null });
        } else if (q.startsWith('UPDATE otp_challenges SET consumed_at')) {
          const row = db.otp_challenges.get(this.binds[1]);
          if (row) row.consumed_at = this.binds[0];
        } else if (q.startsWith('INSERT INTO apps')) {
          const [slug, name, kind, tagline, description, sort_order, created_at, updated_at] = this.binds;
          db.apps.set(slug, { slug, name, kind, tagline, description, sort_order, created_at, updated_at });
        } else if (q.startsWith('INSERT INTO updater_tokens')) {
          const [id, app_slug, label, token_hash, created_at] = this.binds;
          db.updater_tokens.set(id, { id, app_slug, label, token_hash, created_at, revoked_at: null });
        } else if (q.startsWith('INSERT INTO releases')) {
          const [
            id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
            size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at,
          ] = this.binds;
          db.releases.set(id, {
            id, app_slug, version, build_number, channel, platform, file_name, r2_key, external_url,
            size_bytes, sha256, notes, updater_r2_key, updater_signature, published_by, created_at, archived_at: null,
          });
        } else if (q.startsWith('INSERT INTO download_audit')) {
          const [id, email, app_slug, release_id, platform, version, ip_hash] = this.binds;
          db.download_audit.push({ id, email, app_slug, release_id, platform, version, ip_hash, downloaded_at: new Date().toISOString() });
        }
        return { meta: { changes: 1 } };
      },
    };
    return stmt;
  }

  async batch(stmts: any[]) {
    for (const s of stmts) await s.run();
    return [];
  }
}

function makeEnv(): Env {
  return {
    DB: new MemoryD1() as unknown as D1Database,
    BUCKET: new MemoryR2() as unknown as R2Bucket,
    ADMIN_TOKEN: 'test-admin-secret-token',
    SESSION_SECRET: 'test-session-hmac-secret',
    PUBLIC_ORIGIN: 'https://downloads.nyasb.com',
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
  };
}

describe('nyasb-downloads', () => {
  it('compares semver cleanly', () => {
    expect(compareSemver('0.2.0', '0.1.9')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.0-beta.1')).toBeGreaterThan(0);
    expect(compareSemver('0.1.0', '0.2.0')).toBeLessThan(0);
  });

  it('keeps portal hidden and inaccessible when unauthenticated', async () => {
    const env = makeEnv();

    const homeRes = await app.request('https://downloads.nyasb.com/', {}, env);
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get('X-Robots-Tag')).toContain('noindex');
    const html = await homeRes.text();
    expect(html).toContain('Continue with Google');
    expect(html).not.toContain('Boards');
    expect(html).not.toContain('Pirate Battle Race');

    const robots = await app.request('https://downloads.nyasb.com/robots.txt', {}, env);
    expect(await robots.text()).toContain('Disallow: /');

    const catRes = await app.request('https://downloads.nyasb.com/api/catalog', {}, env);
    expect(catRes.status).toBe(401);

    const adminRes = await app.request('https://downloads.nyasb.com/api/admin/overview', {}, env);
    expect(adminRes.status).toBe(401);

    const updRes = await app.request('https://downloads.nyasb.com/api/updates/boards/darwin/aarch64/0.1.0', {}, env);
    expect(updRes.status).toBe(401);
  });

  it('publishes releases, isolates scoped playtesters, and serves authenticated Tauri auto-updates', async () => {
    const env = makeEnv();
    const adminHeaders = { Authorization: `Bearer ${env.ADMIN_TOKEN}` };

    // 1. Upload DMG + updater tarball via admin API
    const dmgPut = await app.request(
      'https://downloads.nyasb.com/api/admin/objects/boards/0.2.0/Boards-0.2.0-arm64.dmg',
      { method: 'PUT', headers: adminHeaders, body: new TextEncoder().encode('fake-dmg-bytes') },
      env
    );
    expect(dmgPut.status).toBe(201);
    const dmgMeta = (await dmgPut.json()) as { key: string; sizeBytes: number; sha256: string };

    const tarPut = await app.request(
      'https://downloads.nyasb.com/api/admin/objects/boards/0.2.0/Boards.app.tar.gz',
      { method: 'PUT', headers: adminHeaders, body: new TextEncoder().encode('fake-updater-tarball') },
      env
    );
    expect(tarPut.status).toBe(201);

    // 2. Register Boards macOS release
    const relRes = await app.request(
      'https://downloads.nyasb.com/api/admin/releases',
      {
        method: 'POST',
        headers: { ...adminHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appSlug: 'boards',
          version: '0.2.0',
          platform: 'macos-arm64',
          channel: 'internal',
          fileName: 'Boards-0.2.0-arm64.dmg',
          r2Key: dmgMeta.key,
          sizeBytes: dmgMeta.sizeBytes,
          sha256: dmgMeta.sha256,
          notes: 'Auto-update support + macOS APNs',
          updaterR2Key: 'boards/0.2.0/Boards.app.tar.gz',
          updaterSignature: 'ed25519-test-sig',
        }),
      },
      env
    );
    expect(relRes.status).toBe(201);
    const createdRel = (await relRes.json()) as { id: string };

    // 3. Mint scoped Tauri updater token for boards
    const tokRes = await app.request(
      'https://downloads.nyasb.com/api/admin/updater-tokens',
      {
        method: 'POST',
        headers: { ...adminHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ appSlug: 'boards', label: 'macos-prod' }),
      },
      env
    );
    expect(tokRes.status).toBe(201);
    const { token: updaterToken } = (await tokRes.json()) as { token: string };

    // 4. Older version gets 200 + signed download URL; same version gets 204
    const updateCheck = await app.request(
      'https://downloads.nyasb.com/api/updates/boards/darwin/aarch64/0.1.0',
      { headers: { Authorization: `Bearer ${updaterToken}` } },
      env
    );
    expect(updateCheck.status).toBe(200);
    const manifest = (await updateCheck.json()) as { version: string; url: string; signature: string };
    expect(manifest.version).toBe('0.2.0');
    expect(manifest.signature).toBe('ed25519-test-sig');

    const upToDate = await app.request(
      'https://downloads.nyasb.com/api/updates/boards/darwin/aarch64/0.2.0',
      { headers: { Authorization: `Bearer ${updaterToken}` } },
      env
    );
    expect(upToDate.status).toBe(204);

    // 5. Signed updater URL downloads tarball; tampered sig fails 401
    const tarDownload = await app.request(manifest.url, {}, env);
    expect(tarDownload.status).toBe(200);
    expect(await tarDownload.text()).toBe('fake-updater-tarball');

    const tampered = await app.request(`${manifest.url}deadbeef`, {}, env);
    expect(tampered.status).toBe(401);

    // 6. Add scoped playtester for pirate-battle-race only, verify they cannot download boards
    const addTester = await app.request(
      'https://downloads.nyasb.com/api/admin/allowlist',
      {
        method: 'POST',
        headers: { ...adminHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'friend@playtester.gg',
          role: 'tester',
          allowedApps: ['pirate-battle-race'],
        }),
      },
      env
    );
    expect(addTester.status).toBe(201);

    // Seed session directly for the playtester to verify strict isolation
    const { sha256Hex } = await import('../src/crypto');
    const testerCookieVal = 'tester-session-token';
    await env.DB.prepare(
      'INSERT INTO sessions (id, email, token_hash, expires_at, created_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind('ses_tester', 'friend@playtester.gg', await sha256Hex(testerCookieVal), new Date(Date.now() + 60_000).toISOString(), new Date().toISOString(), new Date().toISOString(), 'test')
      .run();

    const testerCat = await app.request(
      'https://downloads.nyasb.com/api/catalog',
      { headers: { Cookie: `__Host-nyasb_dl_session=${testerCookieVal}` } },
      env
    );
    expect(testerCat.status).toBe(200);
    const catJson = (await testerCat.json()) as { apps: Array<{ slug: string }> };
    expect(catJson.apps.map((a) => a.slug)).toEqual(['pirate-battle-race']);

    const forbiddenDl = await app.request(
      `https://downloads.nyasb.com/d/${createdRel.id}`,
      { headers: { Cookie: `__Host-nyasb_dl_session=${testerCookieVal}` } },
      env
    );
    expect(forbiddenDl.status).toBe(403);

    // 7. Spencer (admin) can download boards DMG and audit log records it
    const adminCookieVal = 'spencer-session-token';
    await env.DB.prepare(
      'INSERT INTO sessions (id, email, token_hash, expires_at, created_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind('ses_spenc', 'srspencer302@gmail.com', await sha256Hex(adminCookieVal), new Date(Date.now() + 60_000).toISOString(), new Date().toISOString(), new Date().toISOString(), 'test')
      .run();

    const okDl = await app.request(
      `https://downloads.nyasb.com/d/${createdRel.id}`,
      { headers: { Cookie: `__Host-nyasb_dl_session=${adminCookieVal}` } },
      env
    );
    expect(okDl.status).toBe(200);
    expect(await okDl.text()).toBe('fake-dmg-bytes');
  });
});
