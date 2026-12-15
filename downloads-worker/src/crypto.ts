const encoder = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomHex(byteLen = 24): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export function newId(prefix: string): string {
  return `${prefix}_${randomHex(8)}`;
}

export function randomDigits(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String(bytes[i] % 10);
  }
  return out;
}

export async function sha256Hex(input: string | ArrayBuffer | Uint8Array): Promise<string> {
  const bytes =
    typeof input === 'string'
      ? encoder.encode(input)
      : input instanceof Uint8Array
        ? new Uint8Array(input)
        : new Uint8Array(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(digest));
}

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) {
    let diff = 1;
    const len = Math.max(aBytes.length, bBytes.length);
    for (let i = 0; i < len; i++) {
      diff |= (aBytes[i % Math.max(1, aBytes.length)] ?? 0) ^ (bBytes[i % Math.max(1, bBytes.length)] ?? 0);
    }
    return diff === 0;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

export async function hmacSignHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return toHex(new Uint8Array(sig));
}

export async function hmacVerifyHex(secret: string, message: string, sigHex: string): Promise<boolean> {
  const expected = await hmacSignHex(secret, message);
  return timingSafeEqual(expected, sigHex);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// Compare dotted numeric semver strings (ignoring leading 'v' and optional pre-release suffix ordering).
export function compareSemver(aRaw: string, bRaw: string): number {
  const clean = (v: string) => {
    const stripped = v.trim().replace(/^v/i, '');
    const [core, pre = ''] = stripped.split('-', 2);
    const parts = core.split('.').map((n) => parseInt(n, 10) || 0);
    return { major: parts[0] ?? 0, minor: parts[1] ?? 0, patch: parts[2] ?? 0, pre };
  };
  const a = clean(aRaw);
  const b = clean(bRaw);
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.pre === b.pre) return 0;
  if (!a.pre) return 1;
  if (!b.pre) return -1;
  return a.pre.localeCompare(b.pre);
}
