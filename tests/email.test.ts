import { describe, expect, it } from "vitest";
import { isUndeliverable } from "@/lib/email/mailer";
import { buildPasswordResetEmail, buildVerificationEmail } from "@/lib/email/templates";

describe("email safety", () => {
  it("never delivers to a reserved domain", () => {
    for (const address of ["a@example.com", "b@example.org", "c@example.net", "d@foo.test", "e@bar.local", "f@baz.invalid"]) {
      expect(isUndeliverable(address)).toBe(true);
    }
    for (const address of ["christopherbondier@gmail.com", "christopher.bondier@cpe.fr", "x@notre-univers-cbd.fr"]) {
      expect(isUndeliverable(address)).toBe(false);
    }
  });
});

describe("email templates", () => {
  it("always ships a text version next to the HTML one", () => {
    const built = buildVerificationEmail("https://example.org/verifier?token=abc");
    expect(built.text).toContain("https://example.org/verifier?token=abc");
    expect(built.html).toContain("https://example.org/verifier?token=abc");
    expect(built.subject).toBe("Confirmez votre adresse");
  });

  it("names the real recipient when the message was redirected", () => {
    const built = buildPasswordResetEmail("https://example.org/reset?token=abc", "vraie@personne.fr");
    expect(built.text).toContain("vraie@personne.fr");
    expect(built.html).toContain("vraie@personne.fr");
    expect(built.html).toContain("Mode développement");
  });

  it("escapes the values it inserts into HTML", () => {
    const built = buildVerificationEmail('https://example.org/x"><script>alert(1)</script>');
    expect(built.html).not.toContain("<script>alert(1)</script>");
    expect(built.html).toContain("&lt;script&gt;");
  });
});
