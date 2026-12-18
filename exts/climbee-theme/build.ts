// A theme has no code: the build copies static/ (manifest and images) into dist/.
// Usage: node build.ts
import { cp, rm } from "node:fs/promises";

const OUT_DIR = "dist";

await rm(OUT_DIR, { recursive: true, force: true });
await cp("static", OUT_DIR, { recursive: true });
