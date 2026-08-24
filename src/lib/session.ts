export const SESSION_COOKIE = "petpho-session";

// How long a sign-in lasts. The cookie's own maxAge is set from this too, so
// the browser and the server agree on when it stops working.
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

// Comparison that doesn't leak how far it matched via timing. Only safe to call
// with two values of the same, fixed length — the early return on a length
// mismatch would otherwise leak the length of the secret. Everything here
// compares hex digests, which are always 64 characters.
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Is this the configured password? Compared as digests rather than as the raw
// strings, so a timing-safe compare can't be turned into a length oracle.
export async function passwordMatches(candidate: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256Hex(candidate), sha256Hex(expected)]);
  return safeEqual(a, b);
}

// The cookie is a signed expiry stamp — "<expiresAt>.<hmac>" — rather than the
// password or a bare hash of it. Two things follow from that:
//   - a session actually ends. A plain digest of the password never changes, so
//     the only way to retire a leaked cookie was to change the password itself.
//   - what leaks is worth less. A bare SHA-256 of a password is one cheap
//     dictionary pass away from the password; an HMAC over a value the attacker
//     doesn't control isn't.
async function signingKey(password: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(`petpho-session-v2:${password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

async function sign(expiresAt: number, password: string): Promise<string> {
  const mac = await crypto.subtle.sign(
    "HMAC",
    await signingKey(password),
    encoder.encode(String(expiresAt))
  );
  return toHex(mac);
}

export async function issueSession(password: string): Promise<string> {
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  return `${expiresAt}.${await sign(expiresAt, password)}`;
}

export async function verifySession(
  cookie: string | undefined,
  password: string | undefined
): Promise<boolean> {
  if (!cookie || !password) return false;
  const [stamp, signature] = cookie.split(".");
  const expiresAt = Number(stamp);
  if (!signature || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  return safeEqual(signature, await sign(expiresAt, password));
}
