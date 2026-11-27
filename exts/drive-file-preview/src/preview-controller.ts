// Drives one file viewer: decides whether a file gets a Preview, loads its content, frames the
// sandboxed preview page and handles the toggle.

import { INVALID_EXCALIDRAW_REASON, parseScene } from "./excalidraw-scene";
import { EXTENSION_RELOADED_REASON, isContextInvalidated } from "./extension-context";
import { byteLength, MAX_PREVIEW_BYTES, type PreviewKind, previewKind } from "./file-type";
import { log, logError } from "./log";
import { OPEN_TAB_TYPE, type OpenTabMessage, type PreviewPayload, type Theme } from "./messages";
import { PreviewError, TOO_LARGE_REASON } from "./preview-error";
import { framePreview } from "./preview-frame";
import {
  type Controls,
  mountControls,
  mountPreviewHost,
  removeAdded,
  showLoading,
  type ViewerFile,
} from "./viewer";

export interface ControllerDeps {
  win: Window;
  /** The text the viewer shows, or null when it shows none. */
  readViewerText(file: ViewerFile): Promise<string | null>;
  /** Downloads the file with the user's Drive session. */
  downloadFileText(file: ViewerFile): Promise<string>;
  /** The URL of the sandbox page that renders a Preview kind. */
  previewUrl(kind: PreviewKind): string;
  sendMessage(message: OpenTabMessage): Promise<unknown>;
}

/** How often, and how long, to wait for the viewer to drop the previous file after a switch. */
const STALE_RETRY_MS = 250;
const STALE_RETRIES = 6;

/** The viewer's theme: dark when its page background is dark, else the browser's preference. */
export function driveTheme(doc: Document): Theme {
  const win = doc.defaultView;
  const background = win?.getComputedStyle(doc.body).backgroundColor ?? "";
  const channels = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(background);
  if (channels && channels[4] !== "0") {
    const [red, green, blue] = [channels[1], channels[2], channels[3]].map(Number) as [
      number,
      number,
      number,
    ];
    return 0.299 * red + 0.587 * green + 0.114 * blue < 128 ? "dark" : "light";
  }
  return win?.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export class PreviewController {
  private generation = 0;
  private controls: Controls | null = null;
  private host: HTMLElement | null = null;
  private lastPayload: PreviewPayload | null = null;
  /** The last file read from the viewer, to spot a viewer that has not switched file yet. */
  private lastRead: { fileKey: string; text: string } | null = null;

  constructor(private readonly deps: ControllerDeps) {}

  /** False when Drive re-rendered away the controls or the Preview this controller added. */
  isIntact(): boolean {
    if (this.controls && !this.controls.root.isConnected) return false;
    return !(this.host && !this.host.isConnected);
  }

  /** Handles the viewer opening a file, switching to another, or closing (null). */
  async show(file: ViewerFile | null): Promise<void> {
    const generation = ++this.generation;
    removeAdded(this.deps.win.document);
    this.controls = null;
    this.host = null;
    this.lastPayload = null;
    if (!file) {
      log("viewer closed");
      return;
    }
    const kind = previewKind(file.name);
    if (!kind) {
      log("viewer opened; no preview for this file type", file.name);
      return;
    }
    log("viewer opened", file.name, kind);

    const controls = mountControls(file, {
      onPreview: () => {
        log("click: Preview", file.name);
        this.setVisible(true);
      },
      onSource: () => {
        log("click: Source", file.name);
        this.setVisible(false);
      },
      onOpenTab: () => {
        log("click: Open in new tab", file.name);
        this.openTab(file, kind);
      },
    });
    this.controls = controls;
    controls.setState("loading");
    const host = mountPreviewHost(file);
    this.host = host;
    const loading = showLoading(host);
    const step = (text: string): void => {
      if (generation !== this.generation) return;
      log("step:", text, file.name);
      loading.setStep(text);
      controls.setState("loading", text);
    };

    try {
      const content = await this.loadContent(file, generation, step);
      if (generation !== this.generation) return;
      if (kind === "excalidraw") {
        step("Checking the Excalidraw scene…");
        if (!parseScene(content)) throw new PreviewError(INVALID_EXCALIDRAW_REASON);
      }
      const payload = this.payload(file, kind, content);
      this.lastPayload = payload;
      step("Rendering the preview…");
      framePreview(host, payload, this.deps.previewUrl(kind), loading.hide);
      controls.setState("preview");
      log("preview shown", file.name);
    } catch (error) {
      if (generation !== this.generation) return;
      host.remove();
      this.host = null;
      const orphaned = isContextInvalidated(error);
      const reason = orphaned
        ? EXTENSION_RELOADED_REASON
        : error instanceof PreviewError
          ? error.message
          : "could not load the file";
      if (error instanceof PreviewError || orphaned) log("no preview", file.name, reason);
      else logError("preview failed", file.name, error);
      controls.setState("error", reason);
    }
  }

  private async loadContent(
    file: ViewerFile,
    generation: number,
    step: (text: string) => void,
  ): Promise<string> {
    step("Checking the file…");
    const viewerText = await this.viewerText(file, generation, step);
    let content = viewerText.text;
    if (content === null) {
      log("no usable viewer text; downloading the file", file.name);
      step("Downloading the file from Drive…");
      try {
        content = await this.deps.downloadFileText(file);
      } catch (error) {
        // Two files can share their content: then the "previous file" text is right.
        if (viewerText.unchanged === null) throw error;
        log("download failed; using the viewer text, which matches the previous file");
        content = viewerText.unchanged;
      }
    }
    if (byteLength(content) > MAX_PREVIEW_BYTES) throw new PreviewError(TOO_LARGE_REASON);
    log("content loaded", file.name, `${byteLength(content)} bytes`);
    return content;
  }

  /**
   * The viewer's text, or a null `text` when there is none or it may still hold the previous file.
   * Right after a file switch Drive may not have replaced the text yet: it then stays the
   * previous file's (waited out, then returned as `unchanged`).
   */
  private async viewerText(
    file: ViewerFile,
    generation: number,
    step: (text: string) => void,
  ): Promise<{ text: string | null; unchanged: string | null }> {
    const previous = this.lastRead;
    const isStale = (text: string | null): boolean =>
      text !== null &&
      previous !== null &&
      previous.fileKey !== file.name &&
      text === previous.text;
    step("Reading the file from Drive's viewer…");
    let text = await this.deps.readViewerText(file);
    for (let retry = 0; isStale(text) && retry < STALE_RETRIES; retry++) {
      step("Waiting for Drive to switch files…");
      await new Promise((resolve) => setTimeout(resolve, STALE_RETRY_MS));
      if (generation !== this.generation) return { text: null, unchanged: null };
      text = await this.deps.readViewerText(file);
    }
    if (text === null) return { text: null, unchanged: null };
    if (isStale(text)) {
      log("viewer still shows the previous file; downloading it");
      return { text: null, unchanged: text };
    }
    if (generation === this.generation) this.lastRead = { fileKey: file.name, text };
    log("read the file from the viewer", file.name);
    return { text, unchanged: null };
  }

  private payload(file: ViewerFile, kind: PreviewKind, content: string): PreviewPayload {
    return { fileName: file.name, kind, content, theme: driveTheme(this.deps.win.document) };
  }

  private setVisible(visible: boolean): void {
    if (!this.host || !this.controls) return;
    this.host.hidden = !visible;
    this.controls.setState(visible ? "preview" : "source");
  }

  private openTab(file: ViewerFile, kind: PreviewKind): void {
    const snapshot = this.lastPayload;
    if (!snapshot || snapshot.fileName !== file.name || snapshot.kind !== kind) {
      log("open in new tab skipped: the preview is not loaded", file.name);
      return;
    }
    log("sending the snapshot to the background worker", file.name);
    const failed = (error: unknown): void =>
      logError("sending the snapshot failed", file.name, error);
    try {
      this.deps
        .sendMessage({ type: OPEN_TAB_TYPE, snapshot })
        .then(() => log("background worker received the snapshot", file.name), failed);
    } catch (error) {
      failed(error);
    }
  }
}
