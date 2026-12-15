import type { AllowlistEntry, AppRecord, ReleaseRecord } from './types';

function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function platformLabel(platform: string): string {
  const labels: Record<string, string> = {
    'macos-arm64': 'macOS (Apple Silicon)',
    'macos-universal': 'macOS (Universal)',
    'macos-x64': 'macOS (Intel)',
    'ios-testflight': 'iOS (TestFlight)',
    'windows-x64': 'Windows (x64)',
    'linux-x64': 'Linux (x64)',
    'android-apk': 'Android (APK)',
  };
  return labels[platform] ?? platform;
}

const SHARED_STYLES = `
  :root {
    --bg: #fafafa;
    --surface: #ffffff;
    --surface-subtle: #f4f4f6;
    --ink: #111318;
    --ink-muted: #5b6270;
    --border: rgba(17, 19, 24, 0.11);
    --accent: #0f172a;
    --accent-blue: #1d4ed8;
    --green: #047857;
    --orange: #b45309;
    --red: #b91c1c;
    --radius: 14px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", system-ui, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; }
  .wrap { max-width: 1020px; margin: 0 auto; padding: 28px 20px 64px; }
  .gate-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 24px;
    box-shadow: 0 1px 2px rgba(17, 19, 24, 0.04);
  }
  .gate-card { width: 100%; max-width: 420px; }
  .brand-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
  .brand-badge {
    width: 32px; height: 32px; border-radius: 9px; background: var(--ink); color: #fff;
    display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; letter-spacing: -0.02em;
  }
  .eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ink-muted); }
  h1 { margin: 0 0 8px; font-size: 24px; letter-spacing: -0.02em; }
  h2 { margin: 0 0 12px; font-size: 18px; letter-spacing: -0.015em; }
  h3 { margin: 0 0 6px; font-size: 16px; letter-spacing: -0.01em; }
  .muted { color: var(--ink-muted); font-size: 14px; }
  .small { font-size: 12px; color: var(--ink-muted); }
  .mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 16px; border-radius: 10px; border: 1px solid var(--border);
    background: var(--surface); color: var(--ink); font-weight: 600; font-size: 14px;
    cursor: pointer; text-decoration: none; transition: background 0.15s, border-color 0.15s;
  }
  .btn:hover { background: var(--surface-subtle); }
  .btn-primary { background: var(--ink); color: #fff; border-color: var(--ink); }
  .btn-primary:hover { background: #262b36; }
  .btn-danger { color: var(--red); border-color: rgba(185, 28, 28, 0.25); }
  .btn-sm { padding: 6px 11px; font-size: 12.5px; border-radius: 8px; }
  .btn-full { width: 100%; }
  input, select, textarea {
    width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--border);
    font: inherit; font-size: 14px; background: #fff; color: var(--ink);
  }
  label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 5px; color: var(--ink-muted); }
  .field { margin-bottom: 12px; }
  .divider { display: flex; align-items: center; gap: 10px; margin: 18px 0; color: var(--ink-muted); font-size: 12px; }
  .divider::before, .divider::after { content: ""; flex: 1; height: 1px; background: var(--border); }
  .alert { padding: 11px 14px; border-radius: 10px; font-size: 13.5px; margin-bottom: 14px; }
  .alert-error { background: #fef2f2; color: var(--red); border: 1px solid #fecaca; }
  .alert-ok { background: #ecfdf5; color: var(--green); border: 1px solid #a7f3d0; }
  .topbar {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding-bottom: 20px; margin-bottom: 24px; border-bottom: 1px solid var(--border); flex-wrap: wrap;
  }
  .pill {
    display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px;
    font-size: 11.5px; font-weight: 600; background: var(--surface-subtle); color: var(--ink-muted);
    border: 1px solid var(--border);
  }
  .pill-admin { background: #eef2ff; color: var(--accent-blue); border-color: rgba(29, 78, 216, 0.2); }
  .pill-game { background: #fef3c7; color: var(--orange); border-color: rgba(180, 83, 9, 0.2); }
  .pill-app { background: #ecfdf5; color: var(--green); border-color: rgba(4, 120, 87, 0.2); }
  .grid { display: grid; gap: 18px; }
  .app-card { display: grid; gap: 16px; }
  .app-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .release-row {
    display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
    padding: 13px 14px; border-radius: 11px; background: var(--surface-subtle); border: 1px solid var(--border);
  }
  .tabs { display: flex; gap: 8px; margin-bottom: 20px; }
  .tab { padding: 8px 14px; border-radius: 9px; border: 1px solid var(--border); background: #fff; font-weight: 600; font-size: 13.5px; cursor: pointer; }
  .tab.active { background: var(--ink); color: #fff; border-color: var(--ink); }
  .hidden { display: none !important; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-muted); }
  .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
`;

// Minimal unauthenticated gate: exposes ZERO app names, counts, or release metadata.
export function renderLoginGate(opts: {
  googleEnabled: boolean;
  emailEnabled: boolean;
  error?: string;
  notice?: string;
  prefillEmail?: string;
}): string {
  const errorHtml = opts.error
    ? `<div class="alert alert-error">${esc(opts.error)}</div>`
    : '';
  const noticeHtml = opts.notice
    ? `<div class="alert alert-ok">${esc(opts.notice)}</div>`
    : '';

  const googleBtn = opts.googleEnabled
    ? `<a href="/auth/google/start" class="btn btn-primary btn-full">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.38-1.56 4.05-5.27 4.05-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 3.85 14.68 3 12.17 3 7.19 3 3.17 7.03 3.17 12s4.02 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.15-1.11z"/></svg>
        Continue with Google
      </a>`
    : '';

  const divider = opts.googleEnabled && opts.emailEnabled ? `<div class="divider">or sign in with email</div>` : '';

  const emailSection = opts.emailEnabled
    ? `<form method="POST" action="/auth/email/start" id="email-start-form">
        <div class="field">
          <label for="email">Invited email address</label>
          <input id="email" name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="${esc(opts.prefillEmail ?? '')}" />
        </div>
        <button type="submit" class="btn ${opts.googleEnabled ? '' : 'btn-primary'} btn-full">Send sign-in code &amp; link</button>
      </form>
      <div class="divider">already have a 6-digit code?</div>
      <form method="POST" action="/auth/email/verify">
        <div class="field">
          <label for="verify-email">Email</label>
          <input id="verify-email" name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="${esc(opts.prefillEmail ?? '')}" />
        </div>
        <div class="field">
          <label for="code">6-digit code</label>
          <input id="code" name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="123456" />
        </div>
        <button type="submit" class="btn btn-full">Verify code</button>
      </form>`
    : '';

  const noAuthHint =
    !opts.googleEnabled && !opts.emailEnabled
      ? `<div class="alert alert-error">Sign-in providers are not configured yet. Set GOOGLE_CLIENT_ID/SECRET or RESEND_API_KEY on this Worker.</div>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex,nofollow,noarchive" />
  <title>Restricted · NYASB</title>
  <style>${SHARED_STYLES}</style>
</head>
<body>
  <div class="gate-wrap">
    <div class="card gate-card">
      <div class="brand-row">
        <span class="brand-badge">NY</span>
        <div>
          <div class="eyebrow">Private Access</div>
          <div style="font-weight:700;font-size:15px;">NYASB Releases</div>
        </div>
      </div>
      <p class="muted" style="margin:0 0 18px;">Sign in with an invited account to continue.</p>
      ${errorHtml}
      ${noticeHtml}
      ${noAuthHint}
      ${googleBtn}
      ${divider}
      ${emailSection}
    </div>
  </div>
</body>
</html>`;
}

export function renderPortalPage(opts: {
  user: AllowlistEntry;
  apps: AppRecord[];
  releasesByApp: Record<string, ReleaseRecord[]>;
  adminData?: {
    allowlist: AllowlistEntry[];
    allApps: AppRecord[];
    updaterTokens: Array<{ id: string; app_slug: string; label: string; created_at: string; revoked_at: string | null }>;
    audit: Array<{
      id: string;
      email: string;
      app_slug: string;
      platform: string;
      version: string;
      downloaded_at: string;
    }>;
  };
}): string {
  const { user, apps, releasesByApp, adminData } = opts;

  const renderAppCard = (app: AppRecord) => {
    const releases = (releasesByApp[app.slug] ?? []).filter((r) => !r.archivedAt);
    const latestByPlatform = new Map<string, ReleaseRecord>();
    for (const rel of releases) {
      if (!latestByPlatform.has(rel.platform)) {
        latestByPlatform.set(rel.platform, rel);
      }
    }
    const latestList = Array.from(latestByPlatform.values());
    const olderList = releases.filter((r) => latestByPlatform.get(r.platform)?.id !== r.id);

    const releaseRows =
      latestList.length > 0
        ? latestList
            .map((rel) => {
              const isLink = Boolean(rel.externalUrl && !rel.r2Key);
              const metaParts = [
                `v${rel.version}${rel.buildNumber ? ` (${rel.buildNumber})` : ''}`,
                rel.channel,
                rel.sizeBytes > 0 ? formatBytes(rel.sizeBytes) : null,
                rel.createdAt.slice(0, 10),
              ].filter(Boolean);
              return `<div class="release-row">
                <div style="min-width:220px;flex:1;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <strong>${esc(platformLabel(rel.platform))}</strong>
                    <span class="pill mono">${esc(metaParts[0]!)}</span>
                    <span class="pill">${esc(rel.channel)}</span>
                  </div>
                  <div class="small" style="margin-top:4px;">${esc(metaParts.slice(2).join(' · '))}${
                rel.sha256 ? ` · <span class="mono">sha256:${esc(rel.sha256.slice(0, 12))}…</span>` : ''
              }</div>
                  ${rel.notes ? `<div class="small" style="margin-top:5px;color:var(--ink);white-space:pre-wrap;">${esc(rel.notes)}</div>` : ''}
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <a href="/d/${encodeURIComponent(rel.id)}" class="btn btn-primary btn-sm"${isLink ? ' target="_blank" rel="noreferrer"' : ''}>
                    ${isLink ? 'Open Link ↗' : 'Download'}
                  </a>
                </div>
              </div>`;
            })
            .join('')
        : `<div class="small" style="padding:10px 0;">No builds published yet.</div>`;

    const olderHtml =
      olderList.length > 0
        ? `<details style="margin-top:4px;">
            <summary class="small" style="cursor:pointer;font-weight:600;">Previous builds (${olderList.length})</summary>
            <div style="display:grid;gap:8px;margin-top:10px;">
              ${olderList
                .slice(0, 10)
                .map(
                  (rel) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;">
                    <div>
                      <strong>${esc(platformLabel(rel.platform))}</strong>
                      <span class="mono" style="margin-left:6px;">v${esc(rel.version)}</span>
                      <span class="small" style="margin-left:6px;">${esc(rel.createdAt.slice(0, 10))}</span>
                    </div>
                    <a href="/d/${encodeURIComponent(rel.id)}" class="btn btn-sm">Download</a>
                  </div>`
                )
                .join('')}
            </div>
          </details>`
        : '';

    return `<section class="card app-card">
      <div class="app-head">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            <h2 style="margin:0;">${esc(app.name)}</h2>
            <span class="pill ${app.kind === 'game' ? 'pill-game' : 'pill-app'}">${esc(app.kind)}</span>
            <span class="small mono">${esc(app.slug)}</span>
          </div>
          ${app.tagline ? `<div class="muted">${esc(app.tagline)}</div>` : ''}
        </div>
      </div>
      ${app.description ? `<p class="small" style="margin:0;">${esc(app.description)}</p>` : ''}
      <div style="display:grid;gap:10px;">${releaseRows}</div>
      ${olderHtml}
    </section>`;
  };

  const appsHtml =
    apps.length > 0
      ? apps.map(renderAppCard).join('')
      : `<div class="card"><p class="muted" style="margin:0;">No apps or playtest builds are currently assigned to your account.</p></div>`;

  const adminSection = adminData
    ? `<div id="panel-admin" class="hidden" style="display:grid;gap:18px;">
        <section class="card">
          <h2>Invite or Update Allowlist</h2>
          <form id="allowlist-form" style="display:grid;gap:12px;">
            <div class="two-col">
              <div>
                <label>Email</label>
                <input name="email" type="email" required placeholder="tester@example.com" />
              </div>
              <div>
                <label>Display name</label>
                <input name="displayName" type="text" placeholder="Optional name" />
              </div>
              <div>
                <label>Role</label>
                <select name="role">
                  <option value="tester">tester (scoped playtester)</option>
                  <option value="admin">admin (all apps + admin tab)</option>
                </select>
              </div>
              <div>
                <label>Allowed apps (comma-separated slugs, or *)</label>
                <input name="allowedApps" type="text" value="pirate-battle-race" placeholder="* or pirate-battle-race, partisan-warfare" />
              </div>
              <div>
                <label>Expires at (optional ISO date)</label>
                <input name="expiresAt" type="text" placeholder="2027-01-31T00:00:00Z" />
              </div>
              <div>
                <label>Note</label>
                <input name="note" type="text" placeholder="Friend / QA / playtester" />
              </div>
            </div>
            <div>
              <button type="submit" class="btn btn-primary btn-sm">Save allowlist entry</button>
              <span id="allowlist-status" class="small" style="margin-left:10px;"></span>
            </div>
          </form>

          <div style="overflow-x:auto;margin-top:18px;">
            <table>
              <thead><tr><th>Email</th><th>Role</th><th>Allowed Apps</th><th>Expires</th><th>Note</th><th></th></tr></thead>
              <tbody>
                ${adminData.allowlist
                  .map(
                    (a) => `<tr>
                      <td class="mono">${esc(a.email)}<div class="small">${esc(a.displayName)}</div></td>
                      <td><span class="pill ${a.role === 'admin' ? 'pill-admin' : ''}">${esc(a.role)}</span></td>
                      <td class="mono">${esc(a.allowedApps.join(', '))}</td>
                      <td class="small">${esc(a.expiresAt ?? 'never')}</td>
                      <td class="small">${esc(a.note)}</td>
                      <td>${
                        a.email !== user.email
                          ? `<button type="button" class="btn btn-danger btn-sm" data-remove-email="${esc(a.email)}">Revoke</button>`
                          : '<span class="small">you</span>'
                      }</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Register App or Game</h2>
          <form id="app-form" style="display:grid;gap:12px;">
            <div class="two-col">
              <div><label>Slug</label><input name="slug" required placeholder="zombs" /></div>
              <div><label>Name</label><input name="name" required placeholder="Zombs" /></div>
              <div>
                <label>Kind</label>
                <select name="kind"><option value="game">game</option><option value="app">app</option></select>
              </div>
              <div><label>Tagline</label><input name="tagline" placeholder="One-line summary" /></div>
            </div>
            <div><label>Description</label><textarea name="description" rows="2" placeholder="Install / playtest notes"></textarea></div>
            <div>
              <button type="submit" class="btn btn-primary btn-sm">Save app/game</button>
              <span id="app-status" class="small" style="margin-left:10px;"></span>
            </div>
          </form>
        </section>

        <section class="card">
          <h2>Auto-Updater Tokens (macOS Tauri)</h2>
          <p class="small" style="margin-top:0;">Scoped read-only bearer tokens so installed desktop apps can fetch private signed update manifests without exposing downloads publicly.</p>
          <form id="updater-token-form" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">
            <div style="flex:1;min-width:160px;">
              <label>App slug</label>
              <select name="appSlug">
                ${adminData.allApps.map((a) => `<option value="${esc(a.slug)}">${esc(a.slug)}</option>`).join('')}
              </select>
            </div>
            <div style="flex:1;min-width:160px;">
              <label>Label</label>
              <input name="label" value="boards-macos" required />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Mint updater token</button>
          </form>
          <div id="updater-token-out" class="small mono" style="margin-top:10px;"></div>
          <div style="overflow-x:auto;margin-top:14px;">
            <table>
              <thead><tr><th>ID</th><th>App</th><th>Label</th><th>Created</th><th>Status</th></tr></thead>
              <tbody>
                ${adminData.updaterTokens
                  .map(
                    (t) => `<tr>
                      <td class="mono">${esc(t.id)}</td>
                      <td class="mono">${esc(t.app_slug)}</td>
                      <td>${esc(t.label)}</td>
                      <td class="small">${esc(t.created_at.slice(0, 10))}</td>
                      <td>${t.revoked_at ? '<span class="small">revoked</span>' : `<button type="button" class="btn btn-danger btn-sm" data-revoke-token="${esc(t.id)}">Revoke</button>`}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>Recent Downloads</h2>
          <div style="overflow-x:auto;">
            <table>
              <thead><tr><th>Time (UTC)</th><th>User</th><th>App</th><th>Platform</th><th>Version</th></tr></thead>
              <tbody>
                ${adminData.audit
                  .map(
                    (row) => `<tr>
                      <td class="small mono">${esc(row.downloaded_at.replace('T', ' ').slice(0, 19))}</td>
                      <td class="mono">${esc(row.email)}</td>
                      <td class="mono">${esc(row.app_slug)}</td>
                      <td>${esc(row.platform)}</td>
                      <td class="mono">v${esc(row.version)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>`
    : '';

  const adminScript = adminData
    ? `<script>
      (() => {
        const tabs = document.querySelectorAll('[data-tab]');
        tabs.forEach((btn) => btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-tab');
          tabs.forEach((b) => b.classList.toggle('active', b === btn));
          document.getElementById('panel-downloads').classList.toggle('hidden', target !== 'downloads');
          document.getElementById('panel-admin').classList.toggle('hidden', target !== 'admin');
        }));

        const allowForm = document.getElementById('allowlist-form');
        allowForm?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(allowForm);
          const apps = String(fd.get('allowedApps') || '').split(',').map((s) => s.trim()).filter(Boolean);
          const res = await fetch('/api/admin/allowlist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: fd.get('email'),
              displayName: fd.get('displayName'),
              role: fd.get('role'),
              allowedApps: apps.length ? apps : ['*'],
              expiresAt: String(fd.get('expiresAt') || '').trim() || null,
              note: fd.get('note'),
            }),
          });
          const data = await res.json();
          const out = document.getElementById('allowlist-status');
          if (res.ok) { out.textContent = 'Saved — reloading…'; location.reload(); }
          else { out.textContent = data.error || 'Error saving entry'; }
        });

        document.querySelectorAll('[data-remove-email]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const email = btn.getAttribute('data-remove-email');
            if (!confirm('Revoke access for ' + email + '?')) return;
            const res = await fetch('/api/admin/allowlist/' + encodeURIComponent(email), { method: 'DELETE' });
            if (res.ok) location.reload();
          });
        });

        const appForm = document.getElementById('app-form');
        appForm?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(appForm);
          const res = await fetch('/api/admin/apps', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              slug: fd.get('slug'),
              name: fd.get('name'),
              kind: fd.get('kind'),
              tagline: fd.get('tagline'),
              description: fd.get('description'),
            }),
          });
          const data = await res.json();
          const out = document.getElementById('app-status');
          if (res.ok) { out.textContent = 'Saved — reloading…'; location.reload(); }
          else { out.textContent = data.error || 'Error saving app'; }
        });

        const tokForm = document.getElementById('updater-token-form');
        tokForm?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(tokForm);
          const res = await fetch('/api/admin/updater-tokens', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appSlug: fd.get('appSlug'), label: fd.get('label') }),
          });
          const data = await res.json();
          const out = document.getElementById('updater-token-out');
          if (res.ok) {
            out.textContent = 'New token (save now, shown once): ' + data.token;
          } else {
            out.textContent = data.error || 'Failed to mint token';
          }
        });

        document.querySelectorAll('[data-revoke-token]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-revoke-token');
            if (!confirm('Revoke updater token ' + id + '?')) return;
            const res = await fetch('/api/admin/updater-tokens/' + encodeURIComponent(id), { method: 'DELETE' });
            if (res.ok) location.reload();
          });
        });
      })();
    </script>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex,nofollow,noarchive" />
  <title>Private Releases · NYASB</title>
  <style>${SHARED_STYLES}</style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:12px;">
        <span class="brand-badge">NY</span>
        <div>
          <div class="eyebrow">NYASB Private Distribution</div>
          <div style="font-weight:800;font-size:18px;letter-spacing:-0.02em;">Apps &amp; Playtest Builds</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <span class="small mono">${esc(user.email)}</span>
        <span class="pill ${user.role === 'admin' ? 'pill-admin' : ''}">${esc(user.role)}</span>
        <form method="POST" action="/auth/logout" style="margin:0;">
          <button type="submit" class="btn btn-sm">Sign out</button>
        </form>
      </div>
    </header>

    ${
      adminData
        ? `<div class="tabs">
            <button type="button" class="tab active" data-tab="downloads">Downloads</button>
            <button type="button" class="tab" data-tab="admin">Admin</button>
          </div>`
        : ''
    }

    <main id="panel-downloads" class="grid">
      ${appsHtml}
    </main>

    ${adminSection}
  </div>
  ${adminScript}
</body>
</html>`;
}
