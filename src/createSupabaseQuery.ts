import {
  buildWhereString,
  buildSelectionSet,
  buildDataQuery,
  buildCountQuery,
  buildFullQuery,
  type TableMetaEntry
} from "./lib/builders";

export type TableMetaMap = Record<string, TableMetaEntry>;

export function createSupabaseQuery(config: { tableMeta: TableMetaMap }) {
  const typedTableMeta = config.tableMeta;

  async function getPaged<
    TTable extends keyof typeof typedTableMeta | string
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

    const whereString = buildWhereString(filters);
    const selectionSet = buildSelectionSet(String(table), join, joinDepth, typedTableMeta);
    const dataQuery = buildDataQuery(String(table), whereString, sort, desc, pageSize, page, selectionSet);
    const countQuery = buildCountQuery(String(table), whereString, includeCount);
    const query = buildFullQuery(dataQuery, countQuery);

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
        apikey: ANON_KEY,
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

  return { getPaged };
}


