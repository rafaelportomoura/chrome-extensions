import { describe, expect, it, vi } from "vitest";
import { type ControllerDeps, driveTheme, PreviewController } from "../src/preview-controller";
import { PreviewError } from "../src/preview-error";
import { ADDED_ATTRIBUTE, readViewer } from "../src/viewer";
import { openViewer, switchFile } from "./fixtures/viewer";

const VIEWER_TEXT = "<p>from viewer</p>";

function deps(overrides: Partial<ControllerDeps> = {}): ControllerDeps {
  return {
    win: window,
    readViewerText: vi.fn(async () => VIEWER_TEXT),
    downloadFileText: vi.fn(async () => "<p>downloaded</p>"),
    previewUrl: (kind) => `about:blank#${kind}`,
    sendMessage: vi.fn(async () => undefined),
    ...overrides,
  };
}

function current() {
  const file = readViewer(document);
  if (!file) throw new Error("no viewer");
  return file;
}

function status(): string {
  return document.querySelector('[role="status"]')?.textContent ?? "";
}

function click(label: string): void {
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  button?.click();
}

const host = () => document.querySelector<HTMLElement>(`[${ADDED_ATTRIBUTE}="preview"]`);

describe("PreviewController", () => {
  it("shows a loading message in the preview area until the frame is ready, and drops it on error", async () => {
    openViewer();
    let release: (text: string) => void = () => undefined;
    const pending = new Promise<string | null>((resolve) => {
      release = resolve;
    });
    const controller = new PreviewController(deps({ readViewerText: () => pending }));
    const shown = controller.show(current());
    expect(host()?.textContent).toContain("Reading the file from Drive's viewer…");
    release(VIEWER_TEXT);
    await shown;
    expect(host()?.querySelector("iframe")).not.toBeNull();

    openViewer();
    await new PreviewController(
      deps({
        readViewerText: async () => null,
        downloadFileText: async () => {
          throw new PreviewError("nope");
        },
      }),
    ).show(current());
    expect(host()).toBeNull();
  });

  it("names the step the load is at, in the preview area and in the controls", async () => {
    openViewer();
    const steps: string[] = [];
    let release: (text: string | null) => void = () => undefined;
    const pending = new Promise<string | null>((resolve) => {
      release = resolve;
    });
    const controller = new PreviewController(
      deps({
        readViewerText: () => pending,
        downloadFileText: async () => {
          steps.push(host()?.textContent ?? "");
          return VIEWER_TEXT;
        },
      }),
    );
    const shown = controller.show(current());
    expect(host()?.textContent).toContain("Reading the file from Drive's viewer…");
    expect(status()).toBe("Reading the file from Drive's viewer…");
    release(null);
    await shown;
    expect(steps[0]).toContain("Downloading the file from Drive…");
    expect(host()?.textContent).not.toContain("Downloading");
  });

  it("tells the user to reload the page when the extension context was invalidated", async () => {
    openViewer();
    await new PreviewController(
      deps({
        previewUrl: () => {
          throw new Error("Extension context invalidated.");
        },
      }),
    ).show(current());
    expect(status()).toBe("extension was reloaded: reload this page");
    expect(host()).toBeNull();
  });

  it("shows the Preview by default, from the editor text", async () => {
    openViewer();
    const d = deps();
    await new PreviewController(d).show(current());
    expect(host()?.querySelector("iframe")?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(host()?.hidden).toBe(false);
    expect(d.downloadFileText).not.toHaveBeenCalled();
  });

  it("frames the Excalidraw page for a valid drawing", async () => {
    const scene = JSON.stringify({ type: "excalidraw", elements: [] });
    openViewer("flow.excalidraw", scene);
    const d = deps({ readViewerText: vi.fn(async () => scene) });
    const controller = new PreviewController(d);
    await controller.show(current());
    expect(host()?.querySelector("iframe")?.getAttribute("src")).toBe("about:blank#excalidraw");
    click("Source");
    expect(host()?.hidden).toBe(true);
    click("Open in new tab");
    expect(d.sendMessage).toHaveBeenCalledWith({
      type: "drive-file-preview:open-tab",
      snapshot: expect.objectContaining({ fileName: "flow.excalidraw", kind: "excalidraw" }),
    });
  });

  it("keeps the Source view for a file that is not an Excalidraw scene", async () => {
    openViewer("flow.excalidraw.json", "{}");
    const d = deps({ readViewerText: vi.fn(async () => "{}") });
    await new PreviewController(d).show(current());
    expect(status()).toBe("not a valid Excalidraw file");
    expect(host()).toBeNull();
  });

  it("toggles between Source and Preview", async () => {
    openViewer();
    await new PreviewController(deps()).show(current());
    click("Source");
    expect(host()?.hidden).toBe(true);
    click("Preview");
    expect(host()?.hidden).toBe(false);
  });

  it("downloads the file when the viewer shows no text", async () => {
    openViewer();
    const d = deps({ readViewerText: vi.fn(async () => null) });
    await new PreviewController(d).show(current());
    expect(d.downloadFileText).toHaveBeenCalledWith(
      expect.objectContaining({ name: "proto.html" }),
    );
    expect(host()).not.toBeNull();
  });

  it("waits out a viewer that still holds the previous file, then uses its new text", async () => {
    vi.useFakeTimers();
    openViewer("a.html", VIEWER_TEXT);
    const second = "<p>second file</p>";
    const readViewerText = vi
      .fn()
      .mockResolvedValueOnce(VIEWER_TEXT)
      .mockResolvedValueOnce(VIEWER_TEXT)
      .mockResolvedValue(second);
    const d = deps({ readViewerText });
    const controller = new PreviewController(d);
    await controller.show(current());
    switchFile("b.html", VIEWER_TEXT);
    const showing = controller.show(current());
    await vi.runAllTimersAsync();
    await showing;
    vi.useRealTimers();
    click("Open in new tab");
    expect(d.sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ snapshot: expect.objectContaining({ content: second }) }),
    );
    expect(d.downloadFileText).not.toHaveBeenCalled();
  });

  it("downloads the file when the viewer keeps the previous file", async () => {
    vi.useFakeTimers();
    openViewer("a.html", VIEWER_TEXT);
    const d = deps();
    const controller = new PreviewController(d);
    await controller.show(current());
    switchFile("b.html", VIEWER_TEXT);
    const showing = controller.show(current());
    await vi.runAllTimersAsync();
    await showing;
    vi.useRealTimers();
    expect(d.downloadFileText).toHaveBeenCalledWith(expect.objectContaining({ name: "b.html" }));
  });

  it("keeps the viewer text when two files share it and the download fails", async () => {
    vi.useFakeTimers();
    openViewer("a.html", VIEWER_TEXT);
    const d = deps({
      downloadFileText: vi.fn(async () => {
        throw new PreviewError("file not found");
      }),
    });
    const controller = new PreviewController(d);
    await controller.show(current());
    switchFile("copy-of-a.html", VIEWER_TEXT);
    const showing = controller.show(current());
    await vi.runAllTimersAsync();
    await showing;
    vi.useRealTimers();
    expect(d.downloadFileText).toHaveBeenCalled();
    expect(host()?.querySelector("iframe")?.title).toBe("Preview of copy-of-a.html");
  });

  it("reads the viewer again when the same file is shown again", async () => {
    openViewer();
    const d = deps();
    const controller = new PreviewController(d);
    await controller.show(current());
    await controller.show(null);
    openViewer();
    await controller.show(current());
    expect(d.downloadFileText).not.toHaveBeenCalled();
    expect(host()).not.toBeNull();
  });

  it("adds nothing for an unsupported file", async () => {
    openViewer("notes.txt", "plain");
    await new PreviewController(deps()).show(current());
    expect(document.querySelectorAll(`[${ADDED_ATTRIBUTE}]`)).toHaveLength(0);
  });

  it("refuses content over 5 MB", async () => {
    openViewer("big.html", "x");
    const big = "x".repeat(5 * 1024 * 1024 + 1);
    await new PreviewController(deps({ readViewerText: vi.fn(async () => big) })).show(current());
    expect(status()).toBe("file larger than 5 MB");
  });

  it("shows the reason when the content cannot be loaded", async () => {
    openViewer();
    const d = deps({
      readViewerText: vi.fn(async () => null),
      downloadFileText: vi.fn(async () => {
        throw new PreviewError("Drive returned 403");
      }),
    });
    await new PreviewController(d).show(current());
    expect(status()).toBe("Drive returned 403");
    expect(host()).toBeNull();
  });

  it("drops a stale load when the user switches file", async () => {
    openViewer();
    let release: (text: string) => void = () => {};
    const slow = new Promise<string>((resolve) => {
      release = resolve;
    });
    const controller = new PreviewController(
      deps({ readViewerText: vi.fn().mockReturnValueOnce(slow).mockResolvedValue("# B") }),
    );
    const first = controller.show(current());
    switchFile("b.md", "# B");
    await controller.show(current());
    release("<p>stale</p>");
    await first;
    expect(document.querySelectorAll(`[${ADDED_ATTRIBUTE}="preview"]`)).toHaveLength(1);
    expect(host()?.querySelector("iframe")?.title).toBe("Preview of b.md");
  });

  it("removes everything when the viewer closes", async () => {
    openViewer();
    const controller = new PreviewController(deps());
    await controller.show(current());
    await controller.show(null);
    expect(document.querySelectorAll(`[${ADDED_ATTRIBUTE}]`)).toHaveLength(0);
  });

  it("sends the snapshot to the background for a new tab", async () => {
    openViewer();
    document.body.style.backgroundColor = "rgb(19, 19, 20)";
    const d = deps();
    await new PreviewController(d).show(current());
    click("Open in new tab");
    expect(d.sendMessage).toHaveBeenCalledWith({
      type: "drive-file-preview:open-tab",
      snapshot: {
        fileName: "proto.html",
        kind: "html",
        content: VIEWER_TEXT,
        theme: "dark",
      },
    });
  });

  it("reports when Drive re-rendered the controls away", async () => {
    openViewer();
    const controller = new PreviewController(deps());
    await controller.show(current());
    expect(controller.isIntact()).toBe(true);
    document.querySelector(`[${ADDED_ATTRIBUTE}="controls"]`)?.remove();
    expect(controller.isIntact()).toBe(false);
  });
});

describe("driveTheme", () => {
  it("follows the viewer's background", () => {
    document.body.style.backgroundColor = "rgb(19, 19, 20)";
    expect(driveTheme(document)).toBe("dark");
    document.body.style.backgroundColor = "rgb(255, 255, 255)";
    expect(driveTheme(document)).toBe("light");
    document.body.style.backgroundColor = "";
  });
});
