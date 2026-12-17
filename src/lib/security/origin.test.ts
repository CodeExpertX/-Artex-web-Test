import { describe, expect, it } from "vitest";
import { isTrustedMutationOrigin } from "@/lib/security/origin";

const config = {
  authBaseUrl: "https://artex.example.test",
  trustedOrigins: ["https://admin.example.test"],
};

function request(origin?: string, url = "https://artex.example.test/api/conversations") {
  return new Request(url, {
    method: "POST",
    headers: origin ? { origin } : {},
  });
}

describe("state-changing route origin validation", () => {
  it("allows the canonical app origin and explicitly trusted origins", () => {
    expect(isTrustedMutationOrigin(request("https://artex.example.test"), config)).toBe(true);
    expect(isTrustedMutationOrigin(request("https://admin.example.test"), config)).toBe(true);
  });

  it("rejects missing, malformed, credentialed, and untrusted origins", () => {
    expect(isTrustedMutationOrigin(request(), config)).toBe(false);
    expect(isTrustedMutationOrigin(request("null"), config)).toBe(false);
    expect(isTrustedMutationOrigin(request("https://attacker.invalid"), config)).toBe(false);
    expect(isTrustedMutationOrigin(request("https://artex.example.test.evil.invalid"), config)).toBe(false);
    expect(isTrustedMutationOrigin(request("https://user@artex.example.test"), config)).toBe(false);
    expect(isTrustedMutationOrigin(request("https://artex.example.test/path"), config)).toBe(false);
  });
});
