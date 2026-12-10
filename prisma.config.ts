import "dotenv/config";
import { defineConfig } from "prisma/config";

/**
 * Prisma CLI configuration.
 *
 * By default the standard (binary) schema engine is used for migrations, which is what
 * Vercel / CI environments download automatically.
 *
 * Set PRISMA_JS_SCHEMA_ENGINE=1 to run the CLI through the WebAssembly schema engine and the
 * node-postgres driver adapter instead (useful in locked-down environments where
 * binaries.prisma.sh is unreachable).
 */
const useJsEngine = process.env.PRISMA_JS_SCHEMA_ENGINE === "1";

export default useJsEngine
  ? defineConfig({
      experimental: { adapter: true },
      engine: "js",
      schema: "prisma/schema.prisma",
      migrations: { path: "prisma/migrations" },
      async adapter() {
        const { PrismaPg } = await import("@prisma/adapter-pg");
        return new PrismaPg({ connectionString: process.env.DATABASE_URL! });
      },
    })
  : defineConfig({
      schema: "prisma/schema.prisma",
      migrations: { path: "prisma/migrations" },
    });
