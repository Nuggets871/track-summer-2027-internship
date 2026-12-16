import { createHash } from "node:crypto";

/**
 * Session cookies and emailed links carry a random secret. Only its SHA-256
 * hash is stored, so a database leak cannot be replayed as a login or used to
 * reset a password.
 *
 * SHA-256 (not scrypt) is the right choice here: the secret is already 256
 * bits of randomness, so there is nothing to brute-force, and lookups must
 * stay fast.
 */
export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}
