import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // Database tests start a full Postgres with PostGIS inside the process.
    hookTimeout: 60_000,
    testTimeout: 20_000,
    // Every database test file starts from an empty database. On a shared server
    // they would wipe each other's.
    fileParallelism: !process.env.TEST_DATABASE_URL,
  },
});
