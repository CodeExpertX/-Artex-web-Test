import { describe, expect, it } from "vitest";
import {
  InvalidJsonBodyError,
  parseConversationCursor,
  parseCreateConversationInput,
  readJsonBody,
  RequestBodyTooLargeError,
} from "@/lib/conversations/validation";

describe("conversation request validation", () => {
  it("trims non-empty user messages and accepts optional UUID conversation ids", () => {
    expect(parseCreateConversationInput({ message: "  hello  " })).toEqual({ message: "hello" });
    expect(parseCreateConversationInput({
      message: "continue",
      conversationId: "123e4567-e89b-12d3-a456-426614174000",
      userId: "attacker-controlled-value",
      providerUrl: "https://attacker.invalid",
    })).toEqual({
      message: "continue",
      conversationId: "123e4567-e89b-12d3-a456-426614174000",
    });
  });

  it.each([
    null,
    [],
    {},
    { message: "  " },
    { message: "hello", conversationId: "not-a-uuid" },
    { message: "x".repeat(12_001) },
  ])("rejects invalid input %#", (value) => {
    expect(parseCreateConversationInput(value)).toBeNull();
  });

  it("accepts only positive PostgreSQL integer cursors", () => {
    expect(parseConversationCursor(null)).toEqual({ valid: true });
    expect(parseConversationCursor("12")).toEqual({ valid: true, beforeSequence: 12 });
    for (const value of ["", "0", "-1", "1.5", "01", "2e3", "2147483648", "not-a-number"]) {
      expect(parseConversationCursor(value)).toEqual({ valid: false });
    }
  });

  it("bounds JSON request bodies and rejects malformed payloads", async () => {
    const validRequest = new Request("https://artex.example.test/api/conversations", {
      method: "POST",
      body: JSON.stringify({ message: "hello" }),
    });
    expect(await readJsonBody(validRequest, 100)).toEqual({ message: "hello" });

    const oversized = new Request("https://artex.example.test/api/conversations", {
      method: "POST",
      body: JSON.stringify({ message: "x".repeat(100) }),
    });
    await expect(readJsonBody(oversized, 20)).rejects.toBeInstanceOf(RequestBodyTooLargeError);

    const malformed = new Request("https://artex.example.test/api/conversations", {
      method: "POST",
      body: "not-json",
    });
    await expect(readJsonBody(malformed)).rejects.toBeInstanceOf(InvalidJsonBodyError);
  });
});
