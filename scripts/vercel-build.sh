#!/usr/bin/env bash
# Vercel build: generate the Prisma client, apply migrations over a *direct* (non-pooled)
# connection, then build Next.js. Works with an explicit DATABASE_URL or with the variables the
# Vercel ↔ Supabase integration injects (POSTGRES_URL_NON_POOLING / POSTGRES_URL).
set -euo pipefail

MIGRATE_URL="${DIRECT_DATABASE_URL:-${POSTGRES_URL_NON_POOLING:-${DATABASE_URL:-${POSTGRES_URL:-}}}}"
if [ -z "$MIGRATE_URL" ]; then
  echo "✗ No database configured. Connect Supabase (Vercel → Storage) or set DATABASE_URL." >&2
  exit 1
fi

npx prisma generate
# node-postgres + managed Postgres SSL: libpq semantics; drop Prisma-only params.
export DATABASE_URL="$(node -e 'const u=new URL(process.argv[1]);u.searchParams.delete("pgbouncer");u.searchParams.delete("supa");const m=u.searchParams.get("sslmode");if(m&&m!=="disable"&&m!=="verify-full"&&!u.searchParams.has("uselibpqcompat"))u.searchParams.set("uselibpqcompat","true");console.log(u.toString())' "$MIGRATE_URL")"
node scripts/migrate.mjs
npx next build
