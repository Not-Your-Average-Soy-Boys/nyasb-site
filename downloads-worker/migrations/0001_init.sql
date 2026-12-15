-- NYASB Private Downloads & Playtest Distribution Portal

CREATE TABLE IF NOT EXISTS allowlist (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'tester' CHECK (role IN ('admin', 'tester')),
  allowed_apps TEXT NOT NULL DEFAULT '[]', -- JSON array of app slugs, or ["*"] for all
  display_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS apps (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'app' CHECK (kind IN ('app', 'game')),
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS releases (
  id TEXT PRIMARY KEY,
  app_slug TEXT NOT NULL REFERENCES apps(slug) ON DELETE CASCADE,
  version TEXT NOT NULL,
  build_number TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'internal' CHECK (channel IN ('internal', 'playtest', 'beta')),
  platform TEXT NOT NULL, -- macos-arm64 | macos-universal | windows-x64 | linux-x64 | ios-testflight | android-apk
  file_name TEXT NOT NULL DEFAULT '',
  r2_key TEXT,
  external_url TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updater_r2_key TEXT,
  updater_signature TEXT,
  published_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  archived_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_releases_app_platform_created
  ON releases (app_slug, platform, created_at DESC);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_otp_email_created ON otp_challenges (email, created_at DESC);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  redirect_to TEXT NOT NULL DEFAULT '/',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_agent TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions (email);

CREATE TABLE IF NOT EXISTS updater_tokens (
  id TEXT PRIMARY KEY,
  app_slug TEXT NOT NULL REFERENCES apps(slug) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'default',
  token_hash TEXT NOT NULL UNIQUE,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_updater_tokens_app ON updater_tokens (app_slug);

CREATE TABLE IF NOT EXISTS download_audit (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  app_slug TEXT NOT NULL,
  release_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  version TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  downloaded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_download_audit_time ON download_audit (downloaded_at DESC);

-- Seed initial NYASB co-founders as admins
INSERT OR IGNORE INTO allowlist (email, role, allowed_apps, display_name, note)
VALUES
  ('srspencer302@gmail.com', 'admin', '["*"]', 'Spencer Rhodes', 'NYASB co-founder'),
  ('sammyben.richards@gmail.com', 'admin', '["*"]', 'Sam Richards', 'NYASB co-founder');

-- Seed initial NYASB apps & games
INSERT OR IGNORE INTO apps (slug, name, kind, tagline, description, sort_order)
VALUES
  ('boards', 'Boards', 'app', 'NYASB agent coordination & human blocker pager', 'iOS (TestFlight) and macOS desktop client with push notifications and signed auto-updates.', 10),
  ('pirate-battle-race', 'Pirate Battle Race', 'game', 'Multiplayer nautical ship racing & chaos', 'Private playtest builds for Windows, macOS, and iOS TestFlight.', 20),
  ('partisan-warfare', 'Partisan Warfare', 'game', 'Unreal Engine 5.9 multiplayer showdown', 'Private playtest builds before public release.', 30);
