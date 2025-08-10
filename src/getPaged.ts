import { tableMeta } from "./generated/tableMeta";

type TableMetaEntry = { scalars: string[]; objects: Record<string, string>; lists: Record<string, string> };
const typedTableMeta = tableMeta as unknown as Record<string, TableMetaEntry>;
type TableMeta = typeof typedTableMeta;

export async function getPaged<
  TTable extends keyof TableMeta
>(
  accessToken: string,
  table: TTable,
  filters: Partial<Record<string, unknown>> = {},
  options: {
    sort?: string;
    desc?: boolean;
    page?: number;
    pageSize?: number;
    includeCount?: boolean;
    join?: boolean | string[];
    joinDepth?: number;
  } = {}
) {
  const {
    sort = "id",
    desc = false,
    page = 1,
    pageSize = 10,
    includeCount = false,
    join = false,
    joinDepth = 1
  } = options;

  const whereString = Object.entries(filters)
    .map(([col, val]) => {
      if (val && typeof val === "object" && 'op' in (val as any)) {
        const v = val as { op: string; value: unknown };
        return `${col}: { ${v.op}: ${JSON.stringify(v.value)} }`;
      }
      if (typeof val === "string" && (val as string).includes("%")) {
        return `${col}: { ilike: ${JSON.stringify(val as string)} }`;
      }
      return `${col}: { eq: ${JSON.stringify(val)} }`;
    })
    .join(", ");

  function buildFields(t: string, depth: number): string {
    const meta = typedTableMeta[t];
    if (!meta) {
      throw new Error(`Unknown table '${t}'. Did you run the generate-meta script?`);
    }
    const scalars = meta.scalars.join("\n");

    if (!join || depth >= joinDepth) return scalars;

    let objJoins = "";
    if (join === true) {
      for (const [field, relTable] of Object.entries(meta.objects)) {
        objJoins += `\n${field} { ${buildFields(relTable, depth + 1)} }`;
      }
      for (const [field, relTable] of Object.entries(meta.lists)) {
        objJoins += `\n${field} { ${buildFields(relTable, depth + 1)} }`;
      }
    } else if (Array.isArray(join)) {
      for (const field of join) {
        if (meta.objects[field]) {
          objJoins += `\n${field} { ${buildFields(meta.objects[field], depth + 1)} }`;
        }
        if (meta.lists[field]) {
          objJoins += `\n${field} { ${buildFields(meta.lists[field], depth + 1)} }`;
        }
      }
    }

    return `${scalars}${objJoins}`;
  }

  const whereClause = whereString ? `where: { ${whereString} }` : "";

  const dataQuery = `
    ${String(table)}(
      ${whereClause}
      orderBy: { ${sort}: ${desc ? "DescNullsLast" : "AscNullsLast"} }
      limit: ${pageSize}
      offset: ${(page - 1) * pageSize}
    ) {
      ${buildFields(String(table), 0)}
    }
  `;

  const aggregateArgs = whereString ? `(where: { ${whereString} })` : "";
  const countQuery = includeCount
    ? `
      ${String(table)}_aggregate${aggregateArgs} {
        aggregate { count }
      }
    `
    : "";

  const query = `
    query {
      ${dataQuery}
      ${countQuery}
    }
  `;

  const SUPABASE_URL =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const ANON_KEY =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";

  if (!SUPABASE_URL) {
    throw new Error("SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) is not set");
  }
  if (!ANON_KEY) {
    throw new Error("SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) is not set");
  }

  const res = await fetch(`${SUPABASE_URL}/graphql/v1`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "apikey": ANON_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query })
  });

  const { data, errors } = await res.json();
  if (errors) throw new Error(JSON.stringify(errors));

  return includeCount
    ? { data: data[String(table)], total: data[`${String(table)}_aggregate`].aggregate.count as number }
    : { data: data[String(table)] };
}
