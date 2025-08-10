import { describe, it, expect } from "vitest";
import { computeTableMeta, unwrapType, type GraphQLType } from "../src/lib/meta";

describe("unwrapType", () => {
  it("returns base type when no wrapping", () => {
    const type = { kind: "SCALAR", name: "String" };
    expect(unwrapType(type)).toEqual({ kind: "SCALAR", name: "String" });
  });

  it("unwraps NonNull wrapper", () => {
    const type = {
      kind: "NON_NULL",
      name: null,
      ofType: { kind: "SCALAR", name: "String" }
    };
    expect(unwrapType(type)).toEqual({ kind: "SCALAR", name: "String" });
  });

  it("unwraps nested wrappers", () => {
    const type = {
      kind: "LIST",
      name: null,
      ofType: {
        kind: "NON_NULL",
        name: null,
        ofType: { kind: "OBJECT", name: "User" }
      }
    };
    expect(unwrapType(type)).toEqual({ kind: "OBJECT", name: "User" });
  });
});

describe("computeTableMeta", () => {
  const mockTypes: GraphQLType[] = [
    {
      name: "users",
      kind: "OBJECT",
      fields: [
        { name: "id", type: { kind: "SCALAR", name: "Int" } },
        { name: "name", type: { kind: "SCALAR", name: "String" } },
        { name: "email", type: { kind: "SCALAR", name: "String" } },
        { name: "created_at", type: { kind: "SCALAR", name: "timestamptz" } },
        { name: "profile", type: { kind: "OBJECT", name: "profiles" } },
        {
          name: "posts",
          type: {
            kind: "OBJECT", 
            name: "posts"
          }
        }
      ]
    },
    {
      name: "posts",
      kind: "OBJECT", 
      fields: [
        { name: "id", type: { kind: "SCALAR", name: "Int" } },
        { name: "title", type: { kind: "SCALAR", name: "String" } },
        { name: "user_id", type: { kind: "SCALAR", name: "uuid" } },
        { name: "author", type: { kind: "OBJECT", name: "users" } }
      ]
    }
  ];

  it("categorizes fields correctly", () => {
    const meta = computeTableMeta(mockTypes);
    
    expect(meta.users).toEqual({
      scalars: ["id", "name", "email", "created_at"],
      objects: { profile: "profiles", posts: "posts" },
      lists: {}
    });
    
    expect(meta.posts).toEqual({
      scalars: ["id", "title", "user_id"],
      objects: { author: "users" },
      lists: {}
    });
  });

  it("handles types without fields", () => {
    const typesWithoutFields: GraphQLType[] = [
      { name: "String", kind: "SCALAR" },
      { name: "Int", kind: "SCALAR" }
    ];
    
    const meta = computeTableMeta(typesWithoutFields);
    expect(meta).toEqual({});
  });

  it("filters out non-table types", () => {
    const mixedTypes: GraphQLType[] = [
      ...mockTypes,
      { name: "Query", kind: "OBJECT", fields: [] },
      { name: "Mutation", kind: "OBJECT", fields: [] },
      { name: "__Schema", kind: "OBJECT", fields: [] }
    ];
    
    const meta = computeTableMeta(mixedTypes);
    expect(Object.keys(meta)).toEqual(["users", "posts"]);
  });

  it("handles empty input", () => {
    const meta = computeTableMeta([]);
    expect(meta).toEqual({});
  });

  it("handles complex nested types", () => {
    const complexType: GraphQLType = {
      name: "complex",
      kind: "OBJECT",
      fields: [
        {
          name: "nested_object",
          type: {
            kind: "NON_NULL",
            ofType: { kind: "OBJECT", name: "nested_items" }
          }
        }
      ]
    };

    const meta = computeTableMeta([complexType]);
    expect(meta.complex.objects).toEqual({ nested_object: "nested_items" });
  });

  it("handles LIST types correctly", () => {
    const typeWithList: GraphQLType = {
      name: "with_lists",
      kind: "OBJECT",
      fields: [
        {
          name: "items",
          type: { kind: "LIST", ofType: { kind: "OBJECT", name: "item" } }
        }
      ]
    };

    const meta = computeTableMeta([typeWithList]);
    // LIST types should be categorized as lists, not objects
    expect(meta.with_lists.lists).toEqual({ items: "item" });
    expect(meta.with_lists.objects).toEqual({});
  });
});