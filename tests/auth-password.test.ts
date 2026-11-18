import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, needsRehash, isLegacyAccount, LEGACY_ACCOUNT_HASH } from "@/lib/auth/password";
import { hashSecret } from "@/lib/auth/tokens";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse 42");
    expect(await verifyPassword("correct horse 42", stored)).toBe(true);
    expect(await verifyPassword("correct horse 43", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("never stores the password itself and salts every hash", async () => {
    const a = await hashPassword("same password 1");
    const b = await hashPassword("same password 1");
    expect(a).not.toContain("same password 1");
    expect(a).not.toBe(b);
    expect(await verifyPassword("same password 1", a)).toBe(true);
    expect(await verifyPassword("same password 1", b)).toBe(true);
  });

  it("treats Unicode-equivalent passwords the same", async () => {
    // "é" as one code point and as e + combining accent must match, otherwise
    // a keyboard difference locks a user out.
    const stored = await hashPassword("caf\u00e9 2024");
    expect(await verifyPassword("cafe\u0301 2024", stored)).toBe(true);
  });

  it("rejects malformed and legacy hashes instead of throwing", async () => {
    for (const bad of ["", "garbage", "scrypt$1$2", "bcrypt$10$abc", LEGACY_ACCOUNT_HASH]) {
      expect(await verifyPassword("anything 1", bad)).toBe(false);
    }
  });

  it("flags hashes made with weaker parameters for rehashing", async () => {
    const current = await hashPassword("password 1");
    expect(needsRehash(current)).toBe(false);
    // Same shape, much cheaper cost factor.
    const weak = current.replace("scrypt$16384$", "scrypt$1024$");
    expect(needsRehash(weak)).toBe(true);
    expect(needsRehash(LEGACY_ACCOUNT_HASH)).toBe(true);
  });

  it("recognises the legacy account sentinel", () => {
    expect(isLegacyAccount(LEGACY_ACCOUNT_HASH)).toBe(true);
    expect(isLegacyAccount("scrypt$x")).toBe(false);
  });
});

describe("secret hashing", () => {
  it("is deterministic and does not reveal the secret", () => {
    const secret = "a-very-secret-value";
    expect(hashSecret(secret)).toBe(hashSecret(secret));
    expect(hashSecret(secret)).not.toContain(secret);
    expect(hashSecret(secret)).toHaveLength(64);
    expect(hashSecret("another")).not.toBe(hashSecret(secret));
  });
});
