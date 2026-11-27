// Adapter for Google Drive's file viewer: finds the file it shows and adds the extension's
// controls and Preview to it. Every added element carries ADDED_ATTRIBUTE so it can be removed as
// a set. The viewer is a page of its own (the top page of a /file/d/<id>/view link, or a framed
// /viewer page over a folder), so this runs in the frame that holds it.

import { viewerIdentity } from "./drive-url";
import { DOWNLOAD_LABEL, MAIN_SELECTOR, NAME_SELECTOR, TEXT_SELECTOR } from "./selectors";

export const ADDED_ATTRIBUTE = "data-drive-file-preview";
/** Marks a viewer the extension made a positioned element, so cleanup can undo it. */
export const POSITIONED_ATTRIBUTE = "data-drive-file-preview-positioned";

export interface ViewerFile {
  /** The viewer's area: covers its header, toolbar and content. */
  viewer: HTMLElement;
  /** The element that holds the file's text. */
  textElement: Element;
  name: string;
  /** Null when the id cannot be told (only the download fallback needs it). */
  fileId: string | null;
  /** The signed-in account index (`/u/<n>/`). */
  authUser: number;
}

const TITLE_SUFFIX = / - Google Drive$/;

function fileName(doc: Document): string {
  const shown = doc.querySelector(NAME_SELECTOR)?.textContent?.trim();
  return shown || doc.title.replace(TITLE_SUFFIX, "").trim();
}

/** The file the open viewer shows, or null when this page shows no text file. */
export function readViewer(doc: Document): ViewerFile | null {
  const textElement = doc.querySelector(TEXT_SELECTOR);
  const viewer = textElement?.closest<HTMLElement>(MAIN_SELECTOR);
  const win = doc.defaultView;
  const name = fileName(doc);
  if (!textElement || !viewer || !win || !name) return null;
  return { viewer, textElement, name, ...viewerIdentity(win, name) };
}

/**
 * Calls `onChange` whenever the viewer opens, switches file or closes (with null), and again for
 * the same file when `isIntact` reports that Drive re-rendered away what was added. Returns a
 * function that stops watching.
 */
export function watchViewer(
  doc: Document,
  onChange: (file: ViewerFile | null) => void,
  isIntact: () => boolean = () => true,
): () => void {
  let current: ViewerFile | null = null;
  const check = (): void => {
    const next = readViewer(doc);
    const same =
      next?.viewer === current?.viewer &&
      next?.textElement === current?.textElement &&
      next?.name === current?.name;
    if (same && isIntact()) return;
    current = next;
    onChange(next);
  };
  const observer = new MutationObserver(check);
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  check();
  return () => observer.disconnect();
}

/** Removes everything the extension added to the page and undoes its style change. */
export function removeAdded(doc: Document): void {
  for (const element of doc.querySelectorAll(`[${ADDED_ATTRIBUTE}]`)) element.remove();
  for (const element of doc.querySelectorAll<HTMLElement>(`[${POSITIONED_ATTRIBUTE}]`)) {
    element.style.position = "";
    element.removeAttribute(POSITIONED_ATTRIBUTE);
  }
}

export type ControlsState = "loading" | "preview" | "source" | "error";

export interface ControlsHandlers {
  onPreview(): void;
  onSource(): void;
  onOpenTab(): void;
}

export interface Controls {
  root: HTMLElement;
  setState(state: ControlsState, message?: string): void;
}

const BUTTON_STYLE =
  "font:500 13px/20px inherit;padding:4px 10px;border:1px solid rgba(255,255,255,.35);" +
  "background:transparent;color:#fff;cursor:pointer;";

function button(doc: Document, label: string, onClick: () => void): HTMLButtonElement {
  const element = doc.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.style.cssText = BUTTON_STYLE;
  element.addEventListener("click", onClick);
  return element;
}

/** Adds the "Preview / Source" toggle and "Open in new tab" left of the download button. */
export function mountControls(file: ViewerFile, handlers: ControlsHandlers): Controls {
  const doc = file.viewer.ownerDocument;
  const root = doc.createElement("div");
  root.setAttribute(ADDED_ATTRIBUTE, "controls");
  root.style.cssText =
    "display:inline-flex;align-items:center;gap:8px;margin-right:8px;color:#fff;font-size:13px;";

  const preview = button(doc, "Preview", handlers.onPreview);
  preview.style.borderRadius = "4px 0 0 4px";
  const source = button(doc, "Source", handlers.onSource);
  source.style.borderRadius = "0 4px 4px 0";
  source.style.marginLeft = "-1px";
  const toggle = doc.createElement("span");
  toggle.setAttribute("role", "group");
  toggle.setAttribute("aria-label", "Preview / Source");
  toggle.style.display = "inline-flex";
  toggle.append(preview, source);

  const openTab = button(doc, "Open in new tab", handlers.onOpenTab);
  openTab.style.borderRadius = "4px";
  const status = doc.createElement("span");
  status.setAttribute("role", "status");
  status.style.cssText = "color:#ffb3a8;max-width:24em;";

  root.append(status, toggle, openTab);
  // The toolbar is not inside the viewer's main area and stacks above it, so the controls go in
  // the toolbar's own row, at its right end. Without a row they sit over the main area instead.
  const row = toolbarRow(file);
  root.style.position = "absolute";
  root.style.right = "24px";
  root.style.zIndex = "2";
  if (row) {
    root.style.top = "50%";
    root.style.transform = "translateY(-50%)";
    row.append(root);
  } else {
    root.style.top = `${FALLBACK_HEADER_HEIGHT + 16}px`;
    file.viewer.append(root);
  }

  const select = (active: HTMLButtonElement | null): void => {
    for (const element of [preview, source]) {
      const on = element === active;
      element.setAttribute("aria-pressed", String(on));
      element.style.background = on ? "rgba(255,255,255,.2)" : "transparent";
    }
  };

  return {
    root,
    setState(state, message) {
      status.textContent = message ?? (state === "loading" ? LOADING_TEXT : "");
      const ready = state === "preview" || state === "source";
      preview.disabled = !ready;
      openTab.disabled = !ready;
      openTab.hidden = state === "error";
      preview.hidden = state === "error";
      source.hidden = state === "error";
      select(state === "preview" ? preview : state === "source" ? source : null);
    },
  };
}

const FALLBACK_HEADER_HEIGHT = 64;
const FALLBACK_TOOLBAR_HEIGHT = 64;

function downloadButton(file: ViewerFile): Element | null {
  for (const button of file.viewer.ownerDocument.querySelectorAll("button[aria-label]")) {
    if (DOWNLOAD_LABEL.test(button.getAttribute("aria-label") ?? "")) return button;
  }
  return null;
}

/** The toolbar: the full-width row that holds the download button, under the header. */
function toolbarRow(file: ViewerFile): HTMLElement | null {
  const viewerWidth = file.viewer.getBoundingClientRect().width;
  let row = downloadButton(file)?.parentElement ?? null;
  while (
    row &&
    row !== file.viewer.ownerDocument.body &&
    row.getBoundingClientRect().width < viewerWidth * 0.9
  ) {
    row = row.parentElement;
  }
  if (!row || row === file.viewer.ownerDocument.body || row === file.viewer) return null;
  if (row.ownerDocument.defaultView?.getComputedStyle(row).position === "static") {
    row.style.position = "relative";
    row.setAttribute(POSITIONED_ATTRIBUTE, "");
  }
  return row;
}

/** Where the Preview starts: the bottom of the toolbar, as an offset inside the viewer. */
function contentTop(file: ViewerFile): number {
  const row = toolbarRow(file);
  if (!row) return FALLBACK_HEADER_HEIGHT + FALLBACK_TOOLBAR_HEIGHT;
  const top = row.getBoundingClientRect().bottom - file.viewer.getBoundingClientRect().top;
  return top > 0 ? top : FALLBACK_HEADER_HEIGHT + FALLBACK_TOOLBAR_HEIGHT;
}

/** Adds the element that holds the Preview, covering the viewer below its header. */
export function mountPreviewHost(file: ViewerFile): HTMLElement {
  const doc = file.viewer.ownerDocument;
  // The host is positioned against the viewer, so the viewer must be a positioned element.
  if (doc.defaultView?.getComputedStyle(file.viewer).position === "static") {
    file.viewer.style.position = "relative";
    file.viewer.setAttribute(POSITIONED_ATTRIBUTE, "");
  }
  const host = doc.createElement("div");
  host.setAttribute(ADDED_ATTRIBUTE, "preview");
  host.style.cssText = `position:absolute;left:0;right:0;bottom:0;top:${contentTop(file)}px;z-index:1;background:#fff;`;
  file.viewer.append(host);
  return host;
}

export const LOADING_TEXT = "Loading preview…";

export interface Loading {
  /** Shows the step the load is at, under the spinner. */
  setStep(step: string): void;
  /** Removes the spinner and the message. */
  hide(): void;
}

/** Fills the Preview host with a spinner and a message that names the current step. */
export function showLoading(host: HTMLElement): Loading {
  const doc = host.ownerDocument;
  const overlay = doc.createElement("div");
  overlay.setAttribute("role", "status");
  overlay.style.cssText =
    "position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;" +
    "justify-content:center;gap:12px;color:#44546f;font:500 14px/20px system-ui,sans-serif;";
  overlay.innerHTML =
    '<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">' +
    '<circle cx="16" cy="16" r="12" fill="none" stroke="#dfe1e6" stroke-width="4"/>' +
    '<path d="M16 4a12 12 0 0 1 12 12" fill="none" stroke="#1a73e8" stroke-width="4" stroke-linecap="round">' +
    '<animateTransform attributeName="transform" type="rotate" from="0 16 16" to="360 16 16" dur="0.9s" repeatCount="indefinite"/>' +
    "</path></svg>";
  const text = doc.createElement("span");
  text.textContent = LOADING_TEXT;
  overlay.append(text);
  host.append(overlay);
  return {
    setStep: (step) => {
      text.textContent = step;
    },
    hide: () => overlay.remove(),
  };
}
