export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  ADMIN_TOKEN: string;
  SESSION_SECRET: string;
  PUBLIC_ORIGIN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export type AllowlistRole = 'admin' | 'tester';
export type AppKind = 'app' | 'game';
export type ReleaseChannel = 'internal' | 'playtest' | 'beta';

export interface AllowlistEntry {
  email: string;
  role: AllowlistRole;
  allowedApps: string[];
  displayName: string;
  note: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppRecord {
  slug: string;
  name: string;
  kind: AppKind;
  tagline: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReleaseRecord {
  id: string;
  appSlug: string;
  version: string;
  buildNumber: string;
  channel: ReleaseChannel;
  platform: string;
  fileName: string;
  r2Key: string | null;
  externalUrl: string | null;
  sizeBytes: number;
  sha256: string;
  notes: string;
  updaterR2Key: string | null;
  updaterSignature: string | null;
  publishedBy: string;
  createdAt: string;
  archivedAt: string | null;
}

export interface SessionContext {
  sessionId: string;
  user: AllowlistEntry;
}

export interface AppBindings {
  Bindings: Env;
  Variables: {
    session?: SessionContext;
  };
}
