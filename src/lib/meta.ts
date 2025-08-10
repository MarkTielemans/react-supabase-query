/**
 * Table metadata generation from GraphQL schema introspection.
 * Analyzes GraphQL types to categorize fields into scalars, objects, and lists.
 */

export type GraphQLType = {
  name: string;
  kind: string;
  fields?: Array<{
    name: string;
    type: any;
  }>;
};

// Recursively unwraps GraphQL type wrappers (NonNull, List) to get base type
export function unwrapType(t: any): { kind: string; name: string } {
  while (t?.ofType) t = t.ofType;
  return { kind: t.kind, name: t.name };
}

// Processes GraphQL schema types into table metadata for query building
export function computeTableMeta(types: GraphQLType[]) {
  const meta: Record<string, { scalars: string[]; objects: Record<string, string>; lists: Record<string, string> }> = {};

  for (const type of types) {
    if (!type.fields) continue;
    if (!/^[a-z0-9_]+$/.test(type.name)) continue;

    const scalars: string[] = [];
    const objects: Record<string, string> = {};
    const lists: Record<string, string> = {};

    for (const field of type.fields) {
      // Check for LIST type before unwrapping
      if (field.type.kind === "LIST" || (field.type.ofType && field.type.ofType.kind === "LIST")) {
        const listType = field.type.kind === "LIST" ? field.type : field.type.ofType;
        const inner = unwrapType(listType.ofType);
        if (inner.kind === "OBJECT") lists[field.name] = inner.name!;
      } else {
        const { kind, name } = unwrapType(field.type);
        
        if (kind === "SCALAR" || name === "timestamptz" || name === "uuid") {
          scalars.push(field.name);
        } else if (kind === "OBJECT") {
          objects[field.name] = name!;
        }
      }
    }

    meta[type.name] = { scalars, objects, lists };
  }

  return meta;
}


