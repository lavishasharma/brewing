// MapLibre 6 runs its worker from a separate module file that the bundler does
// not follow, so it is served as it is from public/maplibre/.
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/maplibre", { recursive: true });
await copyFile(
  "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs",
  "public/maplibre/maplibre-gl-worker.mjs",
);
