// Self-host Excalidraw fonts so the editor never fetches them from a third-party CDN.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const src = path.join(process.cwd(), "node_modules", "@excalidraw", "excalidraw", "dist", "prod", "fonts");
const dest = path.join(process.cwd(), "public", "excalidraw-assets", "fonts");
if (!existsSync(src)) {
  console.warn("[excalidraw-assets] fonts not found, skipping");
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log("[excalidraw-assets] copied fonts to public/excalidraw-assets/fonts");
