// Renders art/ntp.html (1920x1080) to static/images/ntp.png at 1x and ntp@2x.png at 2x with
// headless Chrome; the manifest gives Chrome both, so the image keeps its layout on any display.
// Run it after changing the artwork; the PNGs are committed, so `pnpm build` does not need Chrome.
// Usage: node render.ts [path-to-chrome]
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const chrome = process.argv[2] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

for (const [scale, file] of [
  [1, "ntp.png"],
  [2, "ntp@2x.png"],
] as const) {
  const output = resolve("static/images", file);
  // Headless Chrome on macOS logs harmless errors (certificates, display link, task policy) to
  // stderr; keep them hidden and let execFileSync surface them only when Chrome fails.
  execFileSync(
    chrome,
    [
      "--headless",
      "--hide-scrollbars",
      `--force-device-scale-factor=${scale}`,
      "--window-size=1920,1080",
      `--screenshot=${output}`,
      pathToFileURL(resolve("art/ntp.html")).href,
    ],
    { stdio: "pipe" },
  );
  console.log(`Rendered ${output}`);
}
