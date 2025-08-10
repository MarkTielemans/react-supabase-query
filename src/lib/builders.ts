/**
 * GraphQL query builders for Supabase queries.
 * Constructs typed GraphQL queries with filtering, pagination, and joins.
 */

export type TableMetaEntry = {
  scalars: string[];
  objects: Record<string, string>;
  lists: Record<string, string>;
};

export type TableMetaMap = Record<string, TableMetaEntry>;

// Converts filter object to GraphQL where clause string
export function buildWhereString(filters: Partial<Record<string, unknown>>): string {
  return Object.entries(filters)
    .map(([columnName, value]) => {
      if (value && typeof value === "object" && "op" in (value as any)) {
        const v = value as { op: string; value: unknown };
        return `${columnName}: { ${v.op}: ${JSON.stringify(v.value)} }`;
      }
      if (typeof value === "string" && value.includes("%")) {
        return `${columnName}: { ilike: ${JSON.stringify(value)} }`;
      }
      return `${columnName}: { eq: ${JSON.stringify(value)} }`;
    })
    .join(", ");
}

// Builds GraphQL selection set with optional joins based on table metadata
export function buildSelectionSet(
  tableName: string,
  join: boolean | string[],
  joinDepth: number,
  tableMeta: TableMetaMap,
  depth: number = 0
): string {
  const meta = tableMeta[tableName];
  if (!meta) throw new Error(`Unknown table '${tableName}'. Was metadata generated?`);

  const scalarFields = meta.scalars.join("\n");
  if (!join || depth >= joinDepth) return scalarFields;

  let joinedSelections = "";
  if (join === true) {
    for (const [fieldName, relatedTable] of Object.entries(meta.objects)) {
      joinedSelections += `\n${fieldName} { ${buildSelectionSet(relatedTable, join, joinDepth, tableMeta, depth + 1)} }`;
    }
    for (const [fieldName, relatedTable] of Object.entries(meta.lists)) {
      joinedSelections += `\n${fieldName} { ${buildSelectionSet(relatedTable, join, joinDepth, tableMeta, depth + 1)} }`;
    }
  } else if (Array.isArray(join)) {
    for (const fieldName of join) {
      if (meta.objects[fieldName]) {
        joinedSelections += `\n${fieldName} { ${buildSelectionSet(meta.objects[fieldName], join, joinDepth, tableMeta, depth + 1)} }`;
      }
      if (meta.lists[fieldName]) {
        joinedSelections += `\n${fieldName} { ${buildSelectionSet(meta.lists[fieldName], join, joinDepth, tableMeta, depth + 1)} }`;
      }
    }
  }

  return `${scalarFields}${joinedSelections}`;
}

// Constructs the main data query with pagination and sorting
export function buildDataQuery(
  tableName: string,
  whereString: string,
  sort: string,
  desc: boolean,
  pageSize: number,
  page: number,
  selectionSet: string
): string {
  const whereClause = whereString ? `where: { ${whereString} }` : "";
  const orderDirection = desc ? "DescNullsLast" : "AscNullsLast";
  const offset = (page - 1) * pageSize;
  return `
    ${tableName}(
      ${whereClause}
      orderBy: { ${sort}: ${orderDirection} }
      limit: ${pageSize}
      offset: ${offset}
    ) {
      ${selectionSet}
    }
  `;
}

// Builds count aggregate query when total count is needed
export function buildCountQuery(
  tableName: string,
  whereString: string,
  includeCount: boolean
): string {
  if (!includeCount) return "";
  const args = whereString ? `(where: { ${whereString} })` : "";
  return `
      ${tableName}_aggregate${args} {
        aggregate { count }
      }
    `;
}

// Combines data and count queries into final GraphQL query
export function buildFullQuery(dataQuery: string, countQuery: string): string {
  return `
    query {
      ${dataQuery}
      ${countQuery}
    }
  `;
}


