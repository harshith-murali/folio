import { describe, expect, it } from "vitest";
import { DIAGRAM_TEMPLATES, tablesToSkeleton } from "@/features/canvas/diagram-templates";
import { SHARE_TOKEN_RE, generateShareToken } from "@/lib/tokens";

describe("table diagrams", () => {
  it("builds tables and bound relationship arrows", () => {
    const sk = tablesToSkeleton(DIAGRAM_TEMPLATES.find((t) => t.id === "database")!.source);
    expect(sk.filter((e) => e.id?.toString().startsWith("tbl-"))).toHaveLength(4);
    const arrows = sk.filter((e) => e.type === "arrow");
    expect(arrows).toHaveLength(3);
    expect(arrows[0]).toMatchObject({ start: { id: "tbl-items" }, end: { id: "tbl-users" } });
  });
  it("ignores relationships to unknown tables", () => {
    expect(tablesToSkeleton("a: id\na.x -> missing.id").some((e) => e.type === "arrow")).toBe(false);
  });
});

describe("share tokens", () => {
  it("are 256-bit url-safe and unique", () => {
    const tokens = new Set(Array.from({ length: 1000 }, generateShareToken));
    expect(tokens.size).toBe(1000);
    for (const t of tokens) expect(SHARE_TOKEN_RE.test(t)).toBe(true);
  });
});
