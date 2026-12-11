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

normalize() {
  node -e 'const u=new URL(process.argv[1]);u.searchParams.delete("pgbouncer");u.searchParams.delete("supa");const m=u.searchParams.get("sslmode");if(m&&m!=="disable"&&m!=="verify-full"&&!u.searchParams.has("uselibpqcompat"))u.searchParams.set("uselibpqcompat","true");console.log(u.toString())' "$1"
}

# Prefer the direct/session connection for DDL; fall back to the pooled URL (e.g. when the direct
# host is IPv6-only, which Vercel's build machines can't reach).
POOLED_URL="${DATABASE_URL:-${POSTGRES_URL:-}}"
if ! DATABASE_URL="$(normalize "$MIGRATE_URL")" node scripts/migrate.mjs; then
  if [ -n "$POOLED_URL" ] && [ "$POOLED_URL" != "$MIGRATE_URL" ]; then
    echo "Direct connection failed; retrying migrations through the pooled connection"
    DATABASE_URL="$(normalize "$POOLED_URL")" node scripts/migrate.mjs
  else
    exit 1
  fi
fi

npx next build
