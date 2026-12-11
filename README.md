# Folio

A personal visual workspace: an infinite canvas for sketches and technical diagrams, and a rich-text editor for the documents that go with them. Everything is private by default, saved to PostgreSQL automatically, and can be shared through revocable, view-only links.

- **Canvas** — Excalidraw engine with a custom tool rail (select, hand, draw, rectangle, rounded rectangle, ellipse, circle, diamond, line, arrow, two-way arrow, elbow connector, text, sticky note, images, eraser), grid & snapping, Mermaid/diagram templates (flowchart, system architecture, network, sequence, UML class, database ER), PNG/SVG/PDF/JSON export and JSON import.
- **Documents** — Tiptap editor with H1–H3, bold/italic/underline/strike, inline code, links, bullet/numbered/check lists, quotes, syntax-highlighted code blocks, resizable tables, dividers, slash commands and keyboard shortcuts. Export to Markdown, HTML, PDF (print) or copy to clipboard.
- **Screenshots everywhere** — paste with ⌘V / Ctrl+V, drag & drop (multiple files), or upload from the toolbar, with progress. Canvas images move/resize/rotate like any shape; document images can be resized, aligned, captioned, given alt text, replaced and deleted, and stay exactly where they were placed.
- **Workspace** — home with recents and activity, canvases, documents, folders, favorites, trash with restore, search (titles and content), sort, grid/list views, rename, duplicate, move, version history, light/dark theme.
- **Sharing** — `/share/<256-bit token>`; viewers need no account and cannot edit; images are served through the token with an access check on every request; disable or revoke instantly.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 with shadcn-style Radix components · Better Auth (email + password) · PostgreSQL + Prisma 6 (Rust-free client with `@prisma/adapter-pg`) · Excalidraw 0.18 · Tiptap 3 · Vercel Blob **or** Cloudflare R2 · Vitest + Playwright.

## Quick start (local)

```bash
cp .env.example .env            # then fill DATABASE_URL and BETTER_AUTH_SECRET (openssl rand -base64 32)
npm install                     # also generates the Prisma client and self-hosts Excalidraw fonts
npm run db:deploy               # apply migrations (or: npm run db:deploy:js — see below)
npm run dev                     # http://localhost:3000
```

For local development set `BETTER_AUTH_URL=http://localhost:3000` and `APP_URL=http://localhost:3000`. Without `RESEND_API_KEY`, verification and reset emails are captured at **http://localhost:3000/dev/mailbox** (development only) and printed to the server log. Without object-storage credentials, uploads go to `.data/uploads` on local disk.

## Deploying to Vercel

**Fastest path (Vercel + Supabase):** import the repo in Vercel, then in the project's **Storage** tab connect **Supabase** (creates the database and injects `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `SUPABASE_JWT_SECRET`, …) and a **Blob** store (injects `BLOB_READ_WRITE_TOKEN`), and redeploy. No variables need to be typed: the build applies migrations over the direct connection, the app uses the pooled one, the auth secret is derived from `SUPABASE_JWT_SECRET`, and the public URL comes from `VERCEL_PROJECT_PRODUCTION_URL`. Until an email provider is configured (SMTP or Resend, below), email verification is not enforced (sign-up logs users straight in); add one to turn verification and password-reset emails on. A migration enables Row Level Security on every table so Supabase's public Data API can't read the app's data.

Manual setup:

1. **Database** — create a managed Postgres (Neon, Supabase, Vercel Marketplace…). Use the *pooled* connection string as `DATABASE_URL`.
2. **Storage** — either add a **Vercel Blob** store to the project (this injects `BLOB_READ_WRITE_TOKEN`; the code stores objects with `access: "private"`), or create a private **Cloudflare R2** bucket and set the `R2_*` variables. Files are never served from public bucket URLs; every read goes through an authorizing route.
3. **Email** — either SMTP (`SMTP_HOST`, `SMTP_PORT` (default 465), `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`; e.g. Gmail with an app password: `smtp.gmail.com`) or Resend (`RESEND_API_KEY` + `EMAIL_FROM` on a verified domain).
4. **Environment** — set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `APP_URL` (your production origin, e.g. `https://folio.example.com`) and `CRON_SECRET`. See `.env.example` for everything.
5. **Deploy** — import the repo in Vercel (framework: Next.js). `vercel.json` runs `npm run vercel-build`, which generates the client, runs `prisma migrate deploy`, and builds. It also registers a daily cron (`/api/cron/cleanup`) that deletes uploads no longer referenced by any canvas, document, version or thumbnail (24-hour grace period).

Never commit `.env`. The Vercel filesystem is not used for anything persistent; the app refuses to fall back to local disk when running on Vercel without storage configured.

### Required environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Signs sessions and tokens |
| `BETTER_AUTH_URL`, `APP_URL` | Public origin for auth callbacks and email links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` — or `RESEND_API_KEY`, `EMAIL_FROM` | Verification & password-reset email (turns verification on) |
| `BLOB_READ_WRITE_TOKEN` **or** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Image storage |
| `CRON_SECRET` | Protects the cleanup cron |
| Optional: `DATABASE_POOL_MAX`, `NEXT_PUBLIC_MAX_UPLOAD_MB`, `STORAGE_DRIVER`, `R2_ENDPOINT`, `R2_REGION` | Tuning |

### Migrations without the Prisma schema-engine binary

`npm run db:deploy` uses Prisma Migrate. In locked-down environments where Prisma can't download its engine binary, `npm run db:deploy:js` applies the same `prisma/migrations/*/migration.sql` files with node-postgres and records them in `_prisma_migrations`, so `prisma migrate status/deploy` keep working afterwards. Setting `PRISMA_JS_SCHEMA_ENGINE=1` makes the Prisma CLI use the WebAssembly schema engine instead.

## Architecture

```
app/                     routes (App Router)
  (auth)/                sign-in, sign-up, verify-email, forgot/reset password
  (app)/                 dashboard: home, canvases, documents, favorites, shared, trash, search, folders, settings
  canvas/[id], doc/[id]  editors (full-screen)
  share/[token]          public view-only pages
  api/                   route handlers (items, content, uploads, files, share, folders, versions, trash, cron, auth)
features/
  canvas/                Excalidraw editor, tool rail, diagram templates
  documents/             Tiptap editor, figure (image) node, slash commands, export
  editor/                shared autosave hook, save indicator, version history
  dashboard/             sidebar, item browser, pages chrome
  sharing/               share dialog and public viewers
services/                server-side business logic (items, attachments, sharing, folders)
lib/                     db, auth, storage drivers, content schemas, image sniffing, utils
prisma/                  schema + migrations
tests/unit, tests/e2e    Vitest and Playwright
```

**Data model.** `Item` holds both canvases and documents (`kind`), which keeps folders, favorites, trash, sharing and versions uniform. Canvas `content` is the Excalidraw scene (`elements`, persisted `appState`, and a `files` map of Excalidraw file id → attachment id); document `content` is Tiptap/ProseMirror JSON in which images are `image` nodes carrying `attachmentId`, `width`, `align`, `alt`, `caption`. Image bytes live only in object storage; `Attachment` stores metadata (owner, MIME sniffed from the bytes, size, dimensions, SHA-256) and `AttachmentRef` records which items (current content plus retained versions) reference each file, so a file shared by a duplicate or kept by a version is never deleted. `ShareLink`, `Favorite`, `Folder`, `ItemVersion`, `Workspace`/`WorkspaceMember` (prepared for collaboration) complete the schema.

**Saving.** Edits are debounced (≈1 s idle, at most 5–6 s while editing continuously) and sent as one `PUT` carrying the version the client started from. The server writes only if the stored version still matches (optimistic concurrency); otherwise it returns 409 and the editor offers *Reload* or *Keep mine*. Failures retry with exponential backoff; a localStorage copy of unsaved edits is kept until the server confirms, and is offered for recovery after a crash or offline period. Saves wait for in-flight image uploads, so content never references a file that doesn't exist. Versions are snapshotted automatically at most every 10 minutes of editing, on demand, and before any restore (50 kept per item).

**Security.** All protected routes check the session server-side and scope every query to the owner (404 for anything else). Uploads are validated by magic bytes (PNG, JPEG, WebP, GIF; SVG is rasterized to PNG in the browser and never stored), size-limited, and served with `nosniff` and a restrictive CSP. Share tokens are 256-bit CSPRNG values; a token can only reach files referenced by its own item and owned by its owner, and shared images revalidate on every view, so disabling, revoking or trashing takes effect immediately. Sessions are checked against the database on every request (no cookie cache), so password resets and "sign out other devices" are instant. Auth endpoints are rate-limited in production.

### Engine decision: Excalidraw vs. draw.io

The draw.io repository (jgraph/drawio, Apache-2.0 code, with separate restrictions on its name and logo) was inspected. It is a ~140 MB, mxGraph-based, non-React web application with no npm package; integrating it means either self-hosting the whole webapp or embedding `embed.diagrams.net` in an iframe through its postMessage protocol (a third-party origin, with its own UI and storage format). That adds a second editor, a second data model and an external dependency for features Excalidraw already covers well (shapes, bound connectors, elbow arrows, libraries, images). Folio therefore uses **Excalidraw as the only canvas engine**, and adds technical-diagram capability on top of it: Mermaid → editable-shape conversion (flowcharts, sequence, UML class, architecture and network diagrams with subgraphs) and a table DSL that generates ER diagrams. A draw.io "advanced mode" could later be added as a separate item kind rendered through the embed protocol without touching existing data. Folio uses its own name, mark and UI; no draw.io or Excalidraw branding is shipped.

## Testing

```bash
npm run typecheck && npm run lint && npm test        # TypeScript, ESLint, unit tests (Vitest)
npm run build
DEV_MAILBOX=1 DISABLE_RATE_LIMIT=1 npm start &       # e2e reads emails from /dev/mailbox
E2E_BASE_URL=http://localhost:3000 npm run test:e2e  # Playwright (set E2E_CHROME_PATH to use a system Chrome)
```

The Playwright suite runs against the production build and covers the full 22-step acceptance workflow from the brief (register → verify → sign in → draw → paste a screenshot with the real clipboard → move & resize → autosave → reload → share → incognito view-only check → revoke → document with a pasted screenshot between paragraphs → resize/align/caption → reload → dashboard → edit both again in a new session), plus authentication (unverified sign-in, wrong password, account-enumeration safety, password reset with session revocation, logout, cross-user isolation), documents (formatting, checklists, code highlighting, tables, multi-image drag & drop, Markdown/HTML export with embedded images), canvases (multi-image drop, diagram templates, PNG/SVG/PDF/JSON export, JSON import with re-upload), dashboard management (rename, duplicate, favorites, folders, search, sort, trash, restore, permanent delete), version history, two-tab conflict detection and public document sharing.

## Known limitations

- **Not deployed yet** — no Vercel, database or storage credentials were available while building; the app has been built and tested against a local PostgreSQL and local-disk storage. The Vercel Blob and R2 drivers are implemented and type-checked but were not exercised against the real services.
- **Upload size** — Vercel functions accept ~4.5 MB request bodies, so images are capped at 4 MB; larger images are downscaled/re-encoded (WebP) in the browser before upload. Direct-to-bucket uploads would lift this limit.
- **Document PDF export** uses the browser's print dialog ("Save as PDF"). Canvas PDF is generated directly.
- **Mermaid conversion** — diagram types that `@excalidraw/mermaid-to-excalidraw` can't convert to shapes are inserted as an image (with a notice). Mermaid is pinned to 11.12.1 because newer releases break the converter's subgraph/class parsing.
- **Collaboration** — no real-time co-editing; "Shared with me" and editor-permission links are scaffolded in the schema and UI only. Conflicts between two tabs are detected, not merged.
- **Email** — requires a Resend account with a verified domain for real delivery.
- **Search** uses case-insensitive `ILIKE` over titles and text excerpts; a full-text index would be the next step for large workspaces.
