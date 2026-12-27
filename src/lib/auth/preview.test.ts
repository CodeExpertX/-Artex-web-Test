import { describe, expect, it } from "vitest";
import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";

describe("local auth preview bypass", () => {
  it("is enabled only in development when explicitly opted in", () => {
    expect(isLocalAuthPreviewEnabled({
      NODE_ENV: "development",
      ARTEX_PREVIEW_AUTH_BYPASS: "true",
    })).toBe(true);

    expect(isLocalAuthPreviewEnabled({
      NODE_ENV: "production",
      ARTEX_PREVIEW_AUTH_BYPASS: "true",
    })).toBe(false);

    expect(isLocalAuthPreviewEnabled({
      NODE_ENV: "development",
    })).toBe(false);
  });
});
