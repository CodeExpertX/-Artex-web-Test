import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("liveness route", () => {
  it("returns a non-cacheable process liveness response without touching dependencies", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
