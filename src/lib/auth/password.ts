import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number },
) => Promise<Buffer>;

/**
 * Password hashing with scrypt from node:crypto, so the app needs no extra
 * dependency to store credentials safely.
 *
 * The stored value carries everything needed to verify it later:
 *   scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>
 * so the cost parameters can be raised in the future without invalidating
 * existing passwords (see needsRehash).
 */

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const PARAMS = { N: 16384, r: 8, p: 1 } as const;

const ALGORITHM = "scrypt";

/** Sentinel stored on accounts migrated from the single-user database: they
 * have no password yet and must set one before signing in. */
export const LEGACY_ACCOUNT_HASH = "!legacy-account";

function encode(salt: Buffer, hash: Buffer, params = PARAMS): string {
  return [ALGORITHM, params.N, params.r, params.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

function decode(stored: string) {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== ALGORITHM) return null;
  const [, n, r, p, salt, hash] = parts;
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  if (!Number.isFinite(params.N) || !Number.isFinite(params.r) || !Number.isFinite(params.p)) return null;
  return { params, salt: Buffer.from(salt, "base64"), hash: Buffer.from(hash, "base64") };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const hash = await scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, PARAMS);
  return encode(salt, hash);
}

/**
 * Verifies a password against a stored hash in constant time.
 *
 * Returns false for the legacy sentinel and for anything malformed, so a
 * broken row can never be signed into.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const decoded = decode(stored);
  if (!decoded) return false;

  const candidate = await scrypt(password.normalize("NFKC"), decoded.salt, decoded.hash.length, decoded.params);
  if (candidate.length !== decoded.hash.length) return false;
  return timingSafeEqual(candidate, decoded.hash);
}

/** True when a stored hash was produced with weaker parameters than today's. */
export function needsRehash(stored: string): boolean {
  const decoded = decode(stored);
  if (!decoded) return true;
  return decoded.params.N < PARAMS.N || decoded.params.r < PARAMS.r || decoded.params.p < PARAMS.p;
}

export function isLegacyAccount(stored: string): boolean {
  return stored === LEGACY_ACCOUNT_HASH;
}

/** A random, URL-safe secret for session cookies and emailed links. */
export function generateSecret(): string {
  return randomBytes(32).toString("base64url");
}
