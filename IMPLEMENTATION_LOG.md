# Implementation log

- Inspected jgraph/drawio: monolithic mxGraph webapp (~140 MB), no npm package, iframe-embed protocol only → chose Excalidraw as the single canvas engine; technical diagrams via Mermaid→shapes and an ER table DSL.
- Scaffolded Next.js 16.5 (App Router, TS, Tailwind v4). Disabled Cache Components (all pages are per-user and dynamic).
- Prisma 6.19 with the Rust-free client (`engineType = "client"`) and `@prisma/adapter-pg`. Binary engines were unreachable in the build sandbox, so migrations are generated with `prisma migrate diff` and a fallback runner (`scripts/migrate.mjs`) applies them compatibly with `_prisma_migrations`.
- Better Auth email/password with required verification, reset, session revocation on reset, rate limiting. Dev mailbox for local email capture.
- Storage abstraction (Vercel Blob private / R2 / local) behind authorizing file routes; magic-byte validation; SHA-256 de-duplication; refcounted cleanup cron.
- Canvas editor: Excalidraw with custom tool rail, upload pipeline for pasted/dropped/inserted images, debounced conflict-safe autosave, thumbnails, exports, diagram dialog.
- Document editor: Tiptap 3, figure node (resize/align/caption/alt/replace), slash menu, paste/drop/upload, exports.
- Sharing: 256-bit tokens, view-only viewers, per-request image authorization with ETag revalidation.

- Shape library (canvas): 62 hand-built, license-clean shapes in four groups — UML/LLD (class, interface, abstract, enum, object, actor, use case, boundary, package, component, deployment node, note, lifeline, activation, messages, state/activity nodes, ER entity), relations (association, inheritance, realization, dependency, aggregation, composition, ER crow's-foot, data flow, async), HLD architecture (databases, cache, queue, server, microservice, serverless, load balancer, API gateway, CDN, internet, cloud, object storage, firewall, router, switch, DNS, search, region/VPC) and end devices. Searchable panel, click or drag to insert; each shape is one editable group.
- Auth hardening: rate-limit counters in Postgres (shared across serverless instances), breached-password check (Have I Been Pwned k-anonymity) in production, account deletion (password + typed confirmation, removes stored files), SMTP email support alongside Resend.

## Bugs found by testing and fixed
- Circle tool didn't square ellipses (tool state reset ran before the check).
- Server page imported a client helper (`itemHref`) → moved to `lib/routes.ts`.
- Inserting an image added a stray empty paragraph and left the image selected (typing replaced it).
- Revoked share links could still serve already-viewed images from browser cache for 60 s → ETag + `no-cache`.
- Password reset didn't sign out other devices for up to 5 minutes (session cookie cache) → cache disabled.
- Opening a dialog from a dropdown left `pointer-events: none` on the page (dashboard unclickable after rename) → non-modal menus.
- Mermaid 11.17 broke subgraph/class conversion → pinned 11.12.1; SVG fallbacks are rasterized to PNG before upload.
- Diagrams inserted on top of each other → placed beside existing content.
