import { describe, it, expect } from "vitest";
import { buildWhereString, buildSelectionSet, buildDataQuery, buildCountQuery, buildFullQuery, type TableMetaMap } from "../src/lib/builders";

describe("buildWhereString", () => {
  it("handles eq, ilike and custom op", () => {
    const where = buildWhereString({
      status: "active",
      name: "%john%",
      created_at: { op: "gt", value: "2024-01-01" }
    });
    expect(where).toContain("status: { eq: \"active\" }");
    expect(where).toContain("name: { ilike: \"%john%\" }");
    expect(where).toContain("created_at: { gt: \"2024-01-01\" }");
  });
});

describe("buildSelectionSet", () => {
  const meta: TableMetaMap = {
    posts: {
      scalars: ["id", "title"],
      objects: { author: "users" },
      lists: { comments: "comments" }
    },
    users: {
      scalars: ["id", "name"],
      objects: { team: "teams" },
      lists: {}
    },
    comments: {
      scalars: ["id", "body"],
      objects: {},
      lists: {}
    },
    teams: {
      scalars: ["id", "name"],
      objects: {},
      lists: {}
    }
  };

  it("returns only scalars when join=false", () => {
    const sel = buildSelectionSet("posts", false, 1, meta);
    expect(sel.trim()).toBe("id\ntitle");
  });

  it("joins specific fields when join is an array", () => {
    const sel = buildSelectionSet("posts", ["author"], 1, meta);
    expect(sel).toContain("id\ntitle");
    expect(sel).toContain("author { id\nname }");
    expect(sel).not.toContain("comments {");
  });

  it("joins all when join=true and respects depth", () => {
    const sel = buildSelectionSet("posts", true, 1, meta);
    expect(sel).toContain("comments { id\nbody }");
    expect(sel).toContain("author { id\nname }");
  });

  it("applies whitelist at deeper levels", () => {
    const sel = buildSelectionSet("posts", ["author", "team"], 2, meta);
    expect(sel).toContain("author {");
    expect(sel).toContain("team {");
    expect(sel).not.toContain("comments {");
  });
});

describe("build queries", () => {
  it("builds data, count and full queries", () => {
    const where = "status: { eq: \"published\" }";
    const selection = "id\ntitle";
    const data = buildDataQuery("posts", where, "created_at", true, 10, 2, selection);
    expect(data).toContain("posts(");
    expect(data).toContain("where: { status: { eq: \"published\" } }");
    expect(data).toContain("orderBy: { created_at: DescNullsLast }");
    expect(data).toContain("limit: 10");
    expect(data).toContain("offset: 10");

    const count = buildCountQuery("posts", where, true);
    expect(count).toContain("posts_aggregate(where: { status: { eq: \"published\" } })");

    const full = buildFullQuery(data, count);
    expect(full.trim().startsWith("query {"));
    expect(full).toContain("posts_aggregate");
  });
});

describe("buildWhereString edge cases", () => {
  it("handles empty filters", () => {
    const where = buildWhereString({});
    expect(where).toBe("");
  });

  it("handles null and undefined values", () => {
    const where = buildWhereString({
      nullValue: null,
      undefinedValue: undefined,
      validValue: "test"
    });
    expect(where).toContain("nullValue: { eq: null }");
    expect(where).toContain("undefinedValue: { eq: undefined }");
    expect(where).toContain("validValue: { eq: \"test\" }");
  });

  it("handles numeric values", () => {
    const where = buildWhereString({
      count: 42,
      price: 19.99,
      zero: 0
    });
    expect(where).toContain("count: { eq: 42 }");
    expect(where).toContain("price: { eq: 19.99 }");
    expect(where).toContain("zero: { eq: 0 }");
  });

  it("handles boolean values", () => {
    const where = buildWhereString({
      active: true,
      deleted: false
    });
    expect(where).toContain("active: { eq: true }");
    expect(where).toContain("deleted: { eq: false }");
  });
});

describe("buildSelectionSet error handling", () => {
  const meta: TableMetaMap = {
    posts: {
      scalars: ["id", "title"],
      objects: { author: "users" },
      lists: { comments: "comments" }
    }
  };

  it("throws error for unknown table", () => {
    expect(() => buildSelectionSet("unknown", false, 1, meta))
      .toThrow("Unknown table 'unknown'. Was metadata generated?");
  });

  it("handles invalid join field names gracefully", () => {
    const sel = buildSelectionSet("posts", ["nonexistent"], 1, meta);
    expect(sel).toBe("id\ntitle");
  });

  it("respects depth limits", () => {
    const sel = buildSelectionSet("posts", true, 0, meta);
    expect(sel).toBe("id\ntitle");
    expect(sel).not.toContain("author");
  });
});

describe("buildDataQuery variations", () => {
  it("handles ascending sort", () => {
    const query = buildDataQuery("posts", "", "created_at", false, 10, 1, "id");
    expect(query).toContain("orderBy: { created_at: AscNullsLast }");
  });

  it("handles empty where string", () => {
    const query = buildDataQuery("posts", "", "id", false, 10, 1, "id");
    expect(query).not.toContain("where:");
  });

  it("calculates offset correctly", () => {
    const query1 = buildDataQuery("posts", "", "id", false, 10, 1, "id");
    expect(query1).toContain("offset: 0");
    
    const query2 = buildDataQuery("posts", "", "id", false, 10, 3, "id");
    expect(query2).toContain("offset: 20");
  });
});

describe("buildCountQuery variations", () => {
  it("returns empty string when includeCount is false", () => {
    const count = buildCountQuery("posts", "status: { eq: \"active\" }", false);
    expect(count).toBe("");
  });

  it("handles empty where string", () => {
    const count = buildCountQuery("posts", "", true);
    expect(count).toContain("posts_aggregate {");
    expect(count).not.toContain("where:");
  });
});


