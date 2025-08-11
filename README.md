## react-supabase-query

[![Build](https://github.com/MarkTielemans/react-supabase-query/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/MarkTielemans/react-supabase-query/actions/workflows/build.yml)
[![Tests](https://github.com/MarkTielemans/react-supabase-query/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/MarkTielemans/react-supabase-query/actions/workflows/test.yml)

A tiny helper to query your Supabase GraphQL API using a single function: `getPaged`. It generates a schema-aware selection set at build-time, then performs paged, sortable, filterable queries at runtime.

### Step-by-step (Next.js + Supabase)

1) Install

```bash
npm install react-supabase-query
```

2) Set environment variables

- `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_SERVICE_KEY` (generator only)
- `SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) (runtime only)

3) Generate metadata

```bash
# Using the package CLI
npx react-supabase-query generate --out src/generated/tableMeta.ts

# or using local script (equivalent)
npm run generate-meta
```

This creates `src/generated/tableMeta.ts` from your Supabase GraphQL schema. Re-run whenever your schema changes.

4) Use in React/TS

```ts
import { createSupabaseQuery } from "react-supabase-query";
import { tableMeta } from "./generated/tableMeta";
const { getPaged } = createSupabaseQuery({ tableMeta });

// accessToken: the user's JWT (e.g., from Supabase Auth session)
const result = await getPaged(
  accessToken,
  "your_table_name",
  // filters
  {
    // primitive equality
    status: "active",
    // ilike for strings containing %
    name: "%john%",
    // custom operator
    created_at: { op: "gt", value: "2024-01-01" }
  },
  // options
  {
    page: 1,
    pageSize: 20,
    sort: "created_at",
    desc: true,
    includeCount: true,
    // join related objects:
    // - true: include all relations up to joinDepth
    // - ["author", "comments"]: whitelist applied at every depth
    // joinDepth: maximum nesting depth to traverse
    join: ["author", "comments"],
    joinDepth: 2
  }
);

// When includeCount is true
// result = { data: [...], total: number }
```

### Notes

- GraphQL must be enabled in your Supabase project. The generator hits `SUPABASE_URL/graphql/v1`. Ensure the `pg_graphql` extension is installed in your database. In the Supabase SQL editor:
  ```sql
  create extension if not exists pg_graphql;
  ```
  Or via the Dashboard: Project Settings → API → GraphQL.
- Generator uses the service key; runtime uses the anon key.
- If generation env vars are missing, a stub is written so builds still pass; at runtime you'll get an error for unknown tables.
- Re-run `npm run generate-meta` whenever your DB schema changes.
- Joins: When `join` is an array, it is a whitelist of relation field names applied at every depth; `joinDepth` limits how far the recursion goes.

### Troubleshooting

- Unknown table error: Re-run `npm run generate-meta` with valid `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`.
- Missing env error at runtime: Ensure URL and ANON key are set.
- Empty results but joins expected: Check `join` array names and increase `joinDepth` if needed.

### Next.js setup

1) Env in `.env.local`

```env
# Build-time (generator)
SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL
SUPABASE_SERVICE_KEY

# Runtime (client/server)
SUPABASE_URL (ssr) or NEXT_PUBLIC_SUPABASE_URL (public)
SUPABASE_ANON_KEY (ssr) or NEXT_PUBLIC_SUPABASE_ANON_KEY (public)
```

2) Generate metadata

```bash
npm run generate-meta
# or on build
npm run build
```

3) Usage on the server (Route Handler or Server Component)

```ts
// app/api/posts/route.ts (Route Handler example)
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createSupabaseQuery } from "react-supabase-query";
import { tableMeta } from "./generated/tableMeta";
const { getPaged } = createSupabaseQuery({ tableMeta });

export async function GET() {
  const cookieStore = cookies();
  const supabase = createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { cookies: () => cookieStore }
  );

  const {
    data: { session }
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token ?? "";
  const result = await getPaged(accessToken, "posts", { status: "published" }, {
    page: 1,
    pageSize: 10,
    includeCount: true,
    join: ["author"],
    joinDepth: 1
  });

  return NextResponse.json(result);
}
```

4) Usage in a Client Component

```ts
"use client";
import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { createSupabaseQuery } from "react-supabase-query";
import { tableMeta } from "./generated/tableMeta";

const { getPaged } = createSupabaseQuery({ tableMeta });

export default function Posts() {
  const [rows, setRows] = useState<any[]>([]);
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    async function load() {
      const {
        data: { session }
      } = await supabase.auth.getSession();
      const token = session?.access_token ?? "";
      const { data } = await getPaged(token, "posts", { status: "published" }, { page: 1, pageSize: 10 });
      setRows(data);
    }
    load();
  }, [supabase]);

  return (
    <ul>
      {rows.map((r) => (
        <li key={r.id}>{r.title}</li>
      ))}
    </ul>
  );
}
```



