import { describe, expect, it } from "vitest";
import {
  filterCommands,
  getSectionContent,
  NAV_ITEMS,
  WORKSPACE_COMMANDS,
} from "./navigation";

describe("workspace navigation metadata", () => {
  it("has unique destinations and command identifiers", () => {
    expect(new Set(NAV_ITEMS.map((item) => item.href)).size).toBe(NAV_ITEMS.length);
    expect(new Set(WORKSPACE_COMMANDS.map((command) => command.id)).size).toBe(
      WORKSPACE_COMMANDS.length,
    );
  });

  it("finds commands across labels, descriptions, and keywords", () => {
    expect(filterCommands(WORKSPACE_COMMANDS, "system appearance").map((item) => item.id)).toContain(
      "theme-system",
    );
    expect(filterCommands(WORKSPACE_COMMANDS, "provider").map((item) => item.id)).toContain(
      "go-providers",
    );
  });

  it("returns all commands for an empty query and none for an unmatched query", () => {
    expect(filterCommands(WORKSPACE_COMMANDS, "")).toHaveLength(WORKSPACE_COMMANDS.length);
    expect(filterCommands(WORKSPACE_COMMANDS, "no-such-command")).toEqual([]);
  });

  it("only returns a page definition for known sections", () => {
    expect(getSectionContent("providers")?.status).toBe("NVIDIA NIM");
    expect(getSectionContent("missing")).toBeUndefined();
    expect(getSectionContent("constructor")).toBeUndefined();
    expect(getSectionContent("__proto__")).toBeUndefined();
  });
});
