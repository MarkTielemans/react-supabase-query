import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createSupabaseQuery } from "../src/createSupabaseQuery";
// Provide a test-scope tableMeta via mocks below

const tableMeta = {
  posts: {
    scalars: ["id", "title", "content"],
    objects: { author: "users" },
    lists: { comments: "comments" }
  },
  users: {
    scalars: ["id", "name", "email"],
    objects: {},
    lists: { posts: "posts" }
  },
  comments: {
    scalars: ["id", "body"],
    objects: {},
    lists: {}
  }
} as const;

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

let getPaged: any;

describe("getPaged", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = {
      ...originalEnv,
      SUPABASE_URL: "https://test.supabase.co",
      SUPABASE_ANON_KEY: "test-anon-key"
    };
    ({ getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any }));
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("makes successful request with basic parameters", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    const mockResponse = {
      data: {
        posts: [
          { id: 1, title: "Test Post", content: "Content" }
        ]
      }
    };

    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve(mockResponse)
    });

    const result = await getPaged("access-token", "posts");

    expect(mockFetch).toHaveBeenCalledWith(
      "https://test.supabase.co/graphql/v1",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer access-token",
          apikey: "test-anon-key",
          "Content-Type": "application/json"
        },
        body: expect.stringContaining("query")
      }
    );

    expect(result).toEqual({ data: mockResponse.data.posts });
  });

  it("handles request with filters and options", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    const mockResponse = {
      data: {
        posts: [{ id: 1, title: "Filtered Post" }],
        posts_aggregate: { aggregate: { count: 1 } }
      }
    };

    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve(mockResponse)
    });

    const result = await getPaged(
      "access-token",
      "posts",
      { status: "published", title: "%test%" },
      {
        sort: "created_at",
        desc: true,
        page: 2,
        pageSize: 5,
        includeCount: true,
        join: ["author"],
        joinDepth: 2
      }
    );

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    
    expect(body.query).toContain("status: { eq: \"published\" }");
    expect(body.query).toContain("title: { ilike: \"%test%\" }");
    expect(body.query).toContain("orderBy: { created_at: DescNullsLast }");
    expect(body.query).toContain("limit: 5");
    expect(body.query).toContain("offset: 5");
    expect(body.query).toContain("posts_aggregate");
    expect(body.query).toContain("author {");

    expect(result).toEqual({
      data: mockResponse.data.posts,
      total: 1
    });
  });

  it("does not include unspecified relations when join is an array", async () => {
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts", {}, { join: ["author"], joinDepth: 2 });

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    expect(body.query).toContain("author {");
    expect(body.query).not.toContain("comments {");
  });

  it("supports custom operator filters", async () => {
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts", { created_at: { op: "gt", value: "2024-01-01" } });

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    expect(body.query).toContain("created_at: { gt: \"2024-01-01\" }");
  });

  it("limits recursion with joinDepth", async () => {
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts", {}, { join: true, joinDepth: 1 });

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    // depth 1 should include direct relations but not nested relations of relations
    expect(body.query).toContain("author {");
    expect(body.query).toContain("comments {");
    expect(body.query).not.toMatch(/author\s*{[\s\S]*posts\s*{/);
  });

  it("throws when table is unknown (missing metadata)", async () => {
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { } })
    });

    await expect(getPaged("token", "unknown" as any)).rejects.toThrow("Unknown table 'unknown'");
  });

  it("uses NEXT_PUBLIC environment variables when available", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_URL: "https://nextjs.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "nextjs-anon-key"
    };

    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts");

    expect(mockFetch).toHaveBeenCalledWith(
      "https://nextjs.supabase.co/graphql/v1",
      expect.objectContaining({
        headers: expect.objectContaining({
          apikey: "nextjs-anon-key"
        })
      })
    );
  });

  it("throws error when SUPABASE_URL is missing", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    await expect(getPaged("token", "posts"))
      .rejects.toThrow("SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) is not set");
  });

  it("throws error when SUPABASE_ANON_KEY is missing", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    await expect(getPaged("token", "posts"))
      .rejects.toThrow("SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) is not set");
  });

  it("handles GraphQL errors from response", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    const errorResponse = {
      data: null,
      errors: [
        { message: "Table 'posts' doesn't exist" },
        { message: "Authentication failed" }
      ]
    };

    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve(errorResponse)
    });

    await expect(getPaged("token", "posts"))
      .rejects.toThrow(JSON.stringify(errorResponse.errors));
  });

  it("handles network errors", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    await expect(getPaged("token", "posts"))
      .rejects.toThrow("Network error");
  });

  it("handles malformed JSON response", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.reject(new Error("Invalid JSON"))
    });

    await expect(getPaged("token", "posts"))
      .rejects.toThrow("Invalid JSON");
  });

  it("uses default options when not provided", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts");

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    
    expect(body.query).toContain("orderBy: { id: AscNullsLast }");
    expect(body.query).toContain("limit: 10");
    expect(body.query).toContain("offset: 0");
    expect(body.query).not.toContain("posts_aggregate");
  });

  it("handles empty filters object", async () => {
    const { getPaged } = createSupabaseQuery({ tableMeta: tableMeta as any });
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ data: { posts: [] } })
    });

    await getPaged("token", "posts", {});

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    
    expect(body.query).not.toContain("where:");
  });

  it("constructs correct GraphQL query structure", async () => {
    mockFetch.mockResolvedValueOnce({
      json: () => Promise.resolve({ 
        data: { 
          posts: [],
          posts_aggregate: { aggregate: { count: 0 } }
        } 
      })
    });

    await getPaged("token", "posts", {}, { includeCount: true });

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse(callArgs[1].body);
    
    expect(body.query).toMatch(/^\s*query\s*{/);
    expect(body.query).toContain("posts(");
    expect(body.query).toContain("posts_aggregate");
    expect(body.query).toMatch(/}\s*$/);
  });
});