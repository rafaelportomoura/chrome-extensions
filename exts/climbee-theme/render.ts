// Renders art/ntp.html to static/images/ntp.png at 2x (3840x2160) with headless Chrome.
// Run it after changing the artwork; the PNG is committed, so `pnpm build` does not need Chrome.
// Usage: node render.ts [path-to-chrome]
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const chrome = process.argv[2] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const output = resolve("static/images/ntp.png");

// Headless Chrome on macOS logs harmless errors (certificates, display link, task policy) to
// stderr; keep them hidden and let execFileSync surface them only when Chrome fails.
execFileSync(
  chrome,
  [
    "--headless",
    "--hide-scrollbars",
    "--force-device-scale-factor=2",
    "--window-size=1920,1080",
    `--screenshot=${output}`,
    pathToFileURL(resolve("art/ntp.html")).href,
  ],
  { stdio: "pipe" },
);

console.log(`Rendered ${output}`);
