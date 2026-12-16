export interface EmailMessageBuilder {
  to: string | { email: string; name: string } | Array<string | { email: string; name: string }>;
  from: string | { email: string; name: string };
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string | { email: string; name: string };
}

export interface EmailSenderBinding {
  send(message: EmailMessageBuilder): Promise<{ messageId?: string } | void>;
}

export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  EMAIL?: EmailSenderBinding;
  ADMIN_TOKEN: string;
  SESSION_SECRET: string;
  PUBLIC_ORIGIN?: string;
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_FROM_NAME?: string;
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
